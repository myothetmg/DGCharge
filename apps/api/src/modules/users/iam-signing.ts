import { createHmac, randomUUID } from 'node:crypto';
import {
    BadRequestException,
    ForbiddenException,
    ConflictException,
    NotFoundException,
    ServiceUnavailableException,
} from '@nestjs/common';
import { PoolClient } from 'pg';

export interface IamIdentity {
    actor: string;
    sid: string;
}

const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uuid(value: unknown): string {
    if (
        typeof value !== 'string' ||
        !uuidPattern.test(value)
    ) {
        throw new BadRequestException('Invalid UUID');
    }

    return value.toLowerCase();
}

export function iamIdentity(r: any): IamIdentity {
    if (!r.identity?.roles?.includes('root_admin')) {
        throw new ForbiddenException(
            'Root administrator required'
        );
    }

    return {
        actor: uuid(r.identity.id),
        sid: uuid(r.identity.sid),
    };
}

export function rolePermissionIdentity(r: any): IamIdentity {
    if (!r.identity?.roles?.some((role: string) => role === 'root_admin' || role === 'admin')) {
        throw new ForbiddenException('Administrator required');
    }
    return { actor: uuid(r.identity.id), sid: uuid(r.identity.sid) };
}

function targetId(
    identity: IamIdentity,
    target: string,
): string {
    const id = uuid(target);

    if (id === identity.actor) {
        throw new ForbiddenException(
            'Self modification prohibited'
        );
    }

    return id;
}

function expiry(): number {
    return Math.floor(Date.now() / 1000) + 30;
}

function sign(message: string): string {
    const configured = process.env.IAM_SIGNING_KEY_HEX;

    if (
        !configured ||
        !/^[0-9a-fA-F]{64}$/.test(configured)
    ) {
        throw new ServiceUnavailableException(
            'IAM signing configuration unavailable'
        );
    }

    const key = Buffer.from(configured, 'hex');

    try {
        return createHmac('sha256', key)
            .update(message, 'utf8')
            .digest('hex');
    } finally {
        key.fill(0);
    }
}

function signedField(value: string): string {
    if (
        typeof value !== 'string' ||
        value.length > 100 ||
        value.includes('|')
    ) {
        throw new BadRequestException(
            'Invalid IAM field'
        );
    }

    return value;
}

async function execute<T>(
    work: () => Promise<T>,
): Promise<T> {
    try {
        return await work();
    } catch (error) {
        const e = error as {
            code?: string;
        };

        switch (e.code) {
            case '42501':
                throw new ForbiddenException(
                    'IAM operation denied'
                );
            case '22023':
            case '22P02':
                throw new BadRequestException(
                    'Invalid IAM operation'
                );
            case 'P0002':
                throw new NotFoundException();
            case '23503':
            case '23505':
            case '23514':
            case '55000':
                throw new ConflictException(
                    'IAM operation conflicts with current state'
                );
            case '55P03':
            case '57014':
            case '40P01':
            case '40001':
                throw new ServiceUnavailableException(
                    'IAM operation temporarily unavailable'
                );
            default:
                throw error;
        }
    }
}

export async function signedChange(
    c: PoolClient,
    identity: IamIdentity,
    target: string,
    operation: string,
    code: string,
    reason: string,
): Promise<number> {
    const id = targetId(identity, target);
    const op = signedField(operation);
    const role = signedField(code);
    const exp = expiry();

    const sig = sign([
        'iam.change',
        identity.actor,
        identity.sid,
        exp,
        id,
        op,
        role,
        reason,
    ].join('|'));

    return execute(async () => {
        const result = await c.query(
            `SELECT public.dg_iam_change_signed(
                $1::uuid,$2::uuid,$3::bigint,$4::text,
                $5::uuid,$6::text,$7::text,$8::text
            ) AS affected`,
            [
                identity.actor,
                identity.sid,
                exp,
                sig,
                id,
                op,
                role,
                reason,
            ],
        );

        const affected = Number(
            result.rows[0]?.affected
        );

        if (
            !Number.isSafeInteger(affected) ||
            affected < 0
        ) {
            throw new Error(
                'Invalid IAM change result'
            );
        }

        return affected;
    });
}

export async function signedPasswordReset(
    c: PoolClient,
    identity: IamIdentity,
    target: string,
    passwordHash: string,
    reason: string,
): Promise<void> {
    const id = targetId(identity, target);

    const payload = JSON.stringify({
        password_hash: passwordHash,
        reason,
    });

    const digest = await c.query(
        `SELECT encode(
            pg_catalog.sha256(convert_to($1::jsonb::text,'UTF8')),
            'hex'
        ) AS hash`,
        [payload],
    );

    const hash = digest.rows[0]?.hash;

    if (
        typeof hash !== 'string' ||
        !/^[0-9a-f]{64}$/.test(hash)
    ) {
        throw new Error(
            'Invalid canonical payload digest'
        );
    }

    const nonce = randomUUID();
    const exp = expiry();

    const sig = sign([
        'iam.credential',
        identity.actor,
        identity.sid,
        exp,
        nonce,
        'password.reset',
        id,
        hash,
    ].join('|'));

    await execute(async () => {
        const result = await c.query(
            `SELECT public.dg_iam_credential_signed(
                $1::uuid,$2::uuid,$3::bigint,$4::text,
                $5::uuid,$6::text,$7::uuid,$8::jsonb
            ) AS id`,
            [
                identity.actor,
                identity.sid,
                exp,
                sig,
                nonce,
                'password.reset',
                id,
                payload,
            ],
        );

        if (result.rows[0]?.id !== id) {
            throw new Error(
                'Invalid credential operation result'
            );
        }
    });
}

export async function signedRevoke(
    c: PoolClient,
    identity: IamIdentity,
    target: string,
): Promise<number> {
    const id = targetId(identity, target);
    const exp = expiry();

    const sig = sign([
        'iam.sessions.revoke',
        identity.actor,
        identity.sid,
        exp,
        id,
    ].join('|'));

    return execute(async () => {
        const result = await c.query(
            `SELECT public.dg_iam_revoke_sessions_signed(
                $1::uuid,$2::uuid,$3::bigint,
                $4::text,$5::uuid
            ) AS affected`,
            [
                identity.actor,
                identity.sid,
                exp,
                sig,
                id,
            ],
        );

        const affected = Number(
            result.rows[0]?.affected
        );

        if (
            !Number.isSafeInteger(affected) ||
            affected < 0
        ) {
            throw new Error(
                'Invalid revocation result'
            );
        }

        return affected;
    });
}

// Batch 03-C.2 - Remaining signed IAM operations.

export interface StaffCreationPayload {
    full_name: string;
    email: string;
    phone: string | null;
    password_hash: string;
    roles: string[];
}

export type IamManageOperation =
    | 'user.update'
    | 'role.create'
    | 'role.update'
    | 'role.delete'
    | 'role.grant'
    | 'role.revoke';

export async function signedStaffCreate(
    c: PoolClient,
    identity: IamIdentity,
    input: StaffCreationPayload,
): Promise<string> {
    if (
        typeof input.full_name !== 'string' ||
        !input.full_name.trim() ||
        input.full_name.length > 150
    ) {
        throw new BadRequestException(
            'Full name must contain 1 to 150 characters'
        );
    }



    if (
        !Array.isArray(input.roles) ||
        input.roles.length < 1 ||
        input.roles.length > 5 ||
        new Set(input.roles).size !== input.roles.length ||
        !input.roles.every(r => typeof r==='string' && /^[a-z][a-z0-9_]{1,49}$/.test(r) && r!=='root_admin')
    ) {
        throw new BadRequestException(
            'Invalid staff roles'
        );
    }

    const id = randomUUID();
    const nonce = randomUUID();

    const payload = JSON.stringify({
        full_name: input.full_name.trim(),
        email: input.email.trim().toLowerCase(),
        phone: input.phone,
        password_hash: input.password_hash,
        roles: input.roles,
    });

    const digest = await c.query(
        `SELECT encode(
            pg_catalog.sha256(convert_to($1::jsonb::text,'UTF8')),
            'hex'
        ) AS hash`,
        [payload],
    );

    const hash = digest.rows[0]?.hash;

    if (
        typeof hash !== 'string' ||
        !/^[0-9a-f]{64}$/.test(hash)
    ) {
        throw new Error(
            'Invalid canonical payload digest'
        );
    }

    const exp = expiry();

    const sig = sign([
        'iam.credential',
        identity.actor,
        identity.sid,
        exp,
        nonce,
        'staff.create',
        id,
        hash,
    ].join('|'));

    return execute(async () => {
        const result = await c.query(
            `SELECT public.dg_iam_credential_signed(
                $1::uuid,$2::uuid,$3::bigint,$4::text,
                $5::uuid,$6::text,$7::uuid,$8::jsonb
            ) AS id`,
            [
                identity.actor,
                identity.sid,
                exp,
                sig,
                nonce,
                'staff.create',
                id,
                payload,
            ],
        );

        if (result.rows[0]?.id !== id) {
            throw new Error(
                'Invalid staff creation result'
            );
        }

        return id;
    });
}

export async function signedManage(
    c: PoolClient,
    identity: IamIdentity,
    target: string,
    operation: IamManageOperation,
    code: string,
    name: string,
): Promise<string> {
    const operations: IamManageOperation[] = [
        'user.update',
        'role.create',
        'role.update',
        'role.delete',
        'role.grant',
        'role.revoke',
    ];

    if (!operations.includes(operation)) {
        throw new BadRequestException(
            'Invalid management operation'
        );
    }

    const id = operation === 'user.update'
        ? targetId(identity, target)
        : uuid(target);

    const field = signedField(code);

    const maximum = operation === 'user.update'
        ? 150
        : 100;

    if (
        typeof name !== 'string' ||
        name.length > maximum ||
        name.includes('|')
    ) {
        throw new BadRequestException(
            'Invalid management name'
        );
    }

    const nonce = randomUUID();
    const exp = expiry();

    const sig = sign([
        'iam.manage',
        identity.actor,
        identity.sid,
        exp,
        nonce,
        operation,
        id,
        field,
        name,
    ].join('|'));

    return execute(async () => {
        const result = await c.query(
            `SELECT public.dg_iam_manage_signed(
                $1::uuid,$2::uuid,$3::bigint,$4::text,
                $5::uuid,$6::text,$7::uuid,$8::text,
                $9::text
            ) AS id`,
            [
                identity.actor,
                identity.sid,
                exp,
                sig,
                nonce,
                operation,
                id,
                field,
                name,
            ],
        );

        if (result.rows[0]?.id !== id) {
            throw new Error(
                'Invalid IAM management result'
            );
        }

        return id;
    });
}

export async function signedManageJson(c: PoolClient, identity: IamIdentity, target: string, op: string, input: object): Promise<string> {
    const id = uuid(target), nonce = randomUUID(), payload = JSON.stringify(input);
    const digest = await c.query("SELECT encode(pg_catalog.sha256(convert_to($1::jsonb::text,'UTF8')),'hex') AS hash", [payload]);
    const hash = digest.rows[0]?.hash;
    if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/.test(hash)) throw new Error('Invalid digest');
    const exp = expiry();
    const sig = sign(['iam.manage.json',identity.actor,identity.sid,exp,nonce,op,id,hash].join('|'));
    return execute(async () => {
        const r = await c.query('SELECT public.dg_iam_manage_json_signed($1::uuid,$2::uuid,$3::bigint,$4::text,$5::uuid,$6::text,$7::uuid,$8::jsonb) AS id',[identity.actor,identity.sid,exp,sig,nonce,op,id,payload]);
        if(r.rows[0]?.id !== id) throw new Error('Invalid IAM result');
        return id;
    });
}

export async function signedReplaceRolePermissions(c: PoolClient, identity: IamIdentity, target: string, expected: string[], desired: string[]): Promise<string> {
    const id = uuid(target), nonce = randomUUID();
    const payload = JSON.stringify({expected_ids: expected, permission_ids: desired});
    const result = await c.query("SELECT encode(pg_catalog.sha256(convert_to($1::jsonb::text,'UTF8')),'hex') AS hash", [payload]);
    const hash = result.rows[0]?.hash;
    if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/.test(hash)) throw new Error('Invalid digest');
    const exp = expiry();
    const signature = sign(['iam.role.permissions.replace',identity.actor,identity.sid,exp,nonce,id,hash].join('|'));
    return execute(async () => {
        const saved = await c.query('SELECT public.dg_role_permissions_replace_signed($1::uuid,$2::uuid,$3::bigint,$4::text,$5::uuid,$6::uuid,$7::jsonb) AS id',
            [identity.actor,identity.sid,exp,signature,nonce,id,payload]);
        if (saved.rows[0]?.id !== id) throw new Error('Invalid permission matrix result');
        return id;
    });
}
