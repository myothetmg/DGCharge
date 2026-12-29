import {
    Injectable,
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Req,
    Body,
    Param,
    Query,
    UseGuards,
    ParseUUIDPipe,
    BadRequestException,
    ForbiddenException,
    NotFoundException,
    ConflictException,
    ServiceUnavailableException,
    Header
} from '@nestjs/common';

import {
    createHmac,
    randomUUID
} from 'node:crypto';

import { Database } from '../../core/database';
import { AuthenticationGuard } from '../auth/guards';
import { PermissionGuard } from '../auth/guards';
import { RequirePermissions } from '../auth/guards';

// DGCHARGE_SIGNED_TARIFF_API_V2

type Scope =
    | 'master'
    | 'station'
    | 'charger'
    | 'connector';

type Operation =
    | 'view'
    | 'create'
    | 'edit'
    | 'activate'
    | 'deactivate'
    | 'delete'
    | 'assign'
    | 'replace'
    | 'unassign';

const UUID =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const REVISION = /^[0-9a-f]{64}$/;

function access(r: any, ...permissions: string[]) {
    const i = r.identity;

    if (
        !i ||
        i.account_type !== 'application_user' ||
        !Array.isArray(i.roles) ||
        !i.roles.includes('root_admin') ||
        !Array.isArray(i.permissions) ||
        !permissions.every(
            p => i.permissions.includes(p)
        ) ||
        !UUID.test(String(i.id ?? '')) ||
        !UUID.test(String(i.sid ?? ''))
    ) {
        throw new ForbiddenException();
    }

    return i;
}

function exactBody(body: any, fields: string[]) {
    if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Object.keys(body).length !== fields.length ||
        !fields.every(k =>
            Object.prototype.hasOwnProperty.call(body,k)
        )
    ) {
        throw new BadRequestException(
            'Invalid request fields'
        );
    }
}

function revision(body: any): string {
    if (
        typeof body.expected_revision !== 'string' ||
        !REVISION.test(body.expected_revision) ||
        body.confirm !== true
    ) {
        throw new BadRequestException(
            'Revision and confirmation required'
        );
    }

    return body.expected_revision;
}

function textFields(body: any) {
    if (
        typeof body.tariff_name !== 'string' ||
        body.tariff_name.trim().length < 1 ||
        body.tariff_name.trim().length > 150 ||
        (
            body.description !== null &&
            (
                typeof body.description !== 'string' ||
                body.description.length > 2000
            )
        )
    ) {
        throw new BadRequestException(
            'Invalid tariff text'
        );
    }

    return {
        tariff_name: body.tariff_name.trim(),
        description: body.description
    };
}

function resourceScope(value: string): Scope {
    if (
        !['station','charger','connector'].includes(value)
    ) {
        throw new BadRequestException(
            'Invalid resource scope'
        );
    }

    return value as Scope;
}

function validId(value: any): string {
    if (
        typeof value !== 'string' ||
        !UUID.test(value)
    ) {
        throw new BadRequestException(
            'Invalid identifier'
        );
    }

    return value.toLowerCase();
}

function integer(
    value: any,
    fallback: number,
    max: number
): number {
    if (value === undefined) return fallback;

    if (
        typeof value !== 'string' ||
        !/^[1-9][0-9]*$/.test(value)
    ) {
        throw new BadRequestException(
            'Invalid pagination'
        );
    }

    const n = Number(value);

    if (!Number.isSafeInteger(n) || n > max) {
        throw new BadRequestException(
            'Invalid pagination'
        );
    }

    return n;
}

@Injectable()
export class SignedTariffService {
    constructor(private readonly db: Database) {}

    async list(r: any, q: any) {
        access(r,'tariff.view');

        if (
            Object.keys(q ?? {}).some(
                k => ![
                    'page','limit','search','status'
                ].includes(k)
            )
        ) {
            throw new BadRequestException(
                'Invalid query'
            );
        }

        const page = integer(q.page,1,100000);
        const limit = integer(q.limit,20,100);

        const search = q.search ?? '';
        const status = q.status ?? 'all';

        if (
            typeof search !== 'string' ||
            search.length > 150 ||
            !['all','active','inactive'].includes(status)
        ) {
            throw new BadRequestException(
                'Invalid filter'
            );
        }

        return this.db.transaction(async c => {
            await c.query(
                'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY'
            );

            const filter = `
                WHERE (
                    $1::text = ''
                    OR strpos(
                        lower(t.tariff_code),
                        lower($1)
                    ) > 0
                    OR strpos(
                        lower(t.tariff_name),
                        lower($1)
                    ) > 0
                )
                AND (
                    $2::text = 'all'
                    OR t.status = $2
                )
            `;

            const count = await c.query(
                `SELECT count(*)::integer AS total
                 FROM public.tariffs t ${filter}`,
                [search.trim(),status]
            );

            const rows = await c.query(
                `SELECT
                    t.id,
                    t.tariff_code,
                    t.tariff_name,
                    t.price_per_kwh::bigint::text
                        AS price_per_kwh,
                    t.currency_code,
                    t.status,
                    t.description,
                    t.created_at,
                    t.updated_at
                 FROM public.tariffs t
                 ${filter}
                 ORDER BY t.tariff_code,t.id
                 LIMIT $3 OFFSET $4`,
                [
                    search.trim(),
                    status,
                    limit,
                    (page - 1) * limit
                ]
            );

            const total = Number(
                count.rows[0].total
            );

            return {
                items: rows.rows,
                pagination: {
                    page,
                    limit,
                    total,
                    total_pages: Math.ceil(total / limit)
                }
            };
        });
    }

    async effective(r: any, id: string) {
        access(r,'tariff.view');

        return this.db.transaction(async c => {
            await c.query(
                'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY'
            );

            const resource = await c.query(
                `SELECT c.id
                 FROM public.connectors c
                 JOIN public.chargers ch
                    ON ch.id = c.charger_id
                 JOIN public.stations s
                    ON s.id = ch.station_id
                 WHERE c.id = $1
                   AND ch.deleted_at IS NULL
                   AND s.deleted_at IS NULL`,
                [id]
            );

            if (resource.rows.length !== 1) {
                throw new NotFoundException(
                    'Connector not found'
                );
            }

            const result = await c.query(
                `SELECT *
                 FROM public.dg_resolve_effective_tariff(
                     $1::uuid,
                     statement_timestamp()
                 )`,
                [id]
            );

            return {
                connector_id: id,
                available: result.rows.length === 1,
                tariff: result.rows[0] ?? null
            };
        });
    }

    async history(
        r: any,
        scope: Scope,
        id: string,
        q: any
    ) {
        access(r,'tariff.view');

        if (
            Object.keys(q ?? {}).some(
                k => !['page','limit'].includes(k)
            )
        ) {
            throw new BadRequestException(
                'Invalid history query'
            );
        }

        const config = {
            station: {
                table: 'station_tariffs',
                column: 'station_id'
            },
            charger: {
                table: 'charger_tariffs',
                column: 'charger_id'
            },
            connector: {
                table: 'connector_tariffs',
                column: 'connector_id'
            }
        } as const;

        if (scope === 'master') {
            throw new BadRequestException(
                'Resource scope required'
            );
        }

        const {table,column} = config[scope];

        const page = integer(q.page,1,100000);
        const limit = integer(q.limit,20,100);

        return this.db.transaction(async c => {
            await c.query(
                'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY'
            );

            const count = await c.query(
                `SELECT count(*)::integer AS total
                 FROM public.${table}
                 WHERE ${column} = $1`,
                [id]
            );

            const rows = await c.query(
                `SELECT
                    a.id,
                    a.${column} AS resource_id,
                    a.tariff_id,
                    t.tariff_code,
                    t.tariff_name,
                    t.price_per_kwh::bigint::text
                        AS price_per_kwh,
                    t.currency_code,
                    a.effective_from,
                    a.effective_to,
                    a.created_at,
                    CASE
                        WHEN a.effective_from >
                             statement_timestamp()
                        THEN 'scheduled'
                        WHEN a.effective_to IS NOT NULL
                         AND a.effective_to <=
                             statement_timestamp()
                        THEN 'expired'
                        ELSE 'current'
                    END AS assignment_status
                 FROM public.${table} a
                 JOIN public.tariffs t
                    ON t.id = a.tariff_id
                 WHERE a.${column} = $1
                 ORDER BY
                    a.effective_from DESC,
                    a.id DESC
                 LIMIT $2 OFFSET $3`,
                [id,limit,(page - 1) * limit]
            );

            const total = Number(
                count.rows[0].total
            );

            return {
                scope,
                resource_id: id,
                items: rows.rows,
                pagination: {
                    page,
                    limit,
                    total,
                    total_pages: Math.ceil(total / limit)
                }
            };
        });
    }

    // DGCHARGE_DIRECT_RATE_API_V1

    async directRate(r: any, body: any) {

        // DGCHARGE_CONNECTOR_ONLY_API_V1

        if (
            !body ||
            typeof body !== 'object' ||
            body.scope !== 'connector' ||
            !Array.isArray(body.items) ||
            body.items.length !== 1
        ) {
            throw new BadRequestException(
                'Exactly one connector is required'
            );
        }


        const identity = access(
            r,
            'tariff.view',
            'tariff.update'
        );

        exactBody(body,[
            'scope',
            'price_per_kwh',
            'items',
            'confirm'
        ]);

        const scope = resourceScope(body.scope);

        if (
            body.confirm !== true ||
            !Number.isSafeInteger(body.price_per_kwh) ||
            body.price_per_kwh < 1 ||
            body.price_per_kwh > 9999999999 ||
            !Array.isArray(body.items) ||
            body.items.length < 1 ||
            body.items.length > 100 ||
            (
                scope !== 'connector' &&
                body.items.length !== 1
            )
        ) {
            throw new BadRequestException(
                'Invalid direct rate request'
            );
        }

        const seen = new Set<string>();

        const items = body.items.map((item: any) => {
            exactBody(item,[
                'resource_id',
                'expected_revision'
            ]);

            const resourceId = validId(
                item.resource_id
            );

            if (
                typeof item.expected_revision !== 'string' ||
                !REVISION.test(item.expected_revision)
            ) {
                throw new BadRequestException(
                    'Invalid assignment revision'
                );
            }

            if (seen.has(resourceId)) {
                throw new BadRequestException(
                    'Duplicate resource'
                );
            }

            seen.add(resourceId);

            return {
                resource_id: resourceId,
                expected_revision: item.expected_revision
            };
        });

        const payload = {
            scope,
            price_per_kwh: body.price_per_kwh,
            items,
            confirm: true
        };

        const serialized = JSON.stringify(payload);

        const actor = String(identity.id).toLowerCase();
        const sid = String(identity.sid).toLowerCase();

        const target = randomUUID();
        const nonce = randomUUID();

        const keyHex =
            process.env.IAM_SIGNING_KEY_HEX ?? '';

        if (!/^[0-9a-fA-F]{64}$/.test(keyHex)) {
            throw new ServiceUnavailableException(
                'Tariff authorization unavailable'
            );
        }

        const key = Buffer.from(keyHex,'hex');

        try {
            return await this.db.transaction(async c => {
                const canonical = await c.query(
                    `SELECT
                        encode(
                            public.digest(
                                convert_to(
                                    ($1::jsonb)::text,
                                    'UTF8'
                                ),
                                'sha256'
                            ),
                            'hex'
                        ) AS hash,
                        (
                            floor(
                                extract(
                                    epoch FROM clock_timestamp()
                                )
                            )::bigint + 25
                        )::text AS expiry`,
                    [serialized]
                );

                const row = canonical.rows[0];

                const message = [
                    'inventory:tariff.direct_rate',
                    actor,
                    sid,
                    row.expiry,
                    nonce,
                    target,
                    row.hash
                ].join('|');

                const signature = createHmac(
                    'sha256',key
                ).update(
                    message,'utf8'
                ).digest('hex');

                const result = await c.query(
                    `SELECT public.dg_tariff_direct_rate_signed(
                        $1::uuid,
                        $2::uuid,
                        $3::bigint,
                        $4::text,
                        $5::uuid,
                        $6::uuid,
                        $7::jsonb
                    ) AS result`,
                    [
                        actor,
                        sid,
                        row.expiry,
                        signature,
                        nonce,
                        target,
                        serialized
                    ]
                );

                const data = result.rows[0]?.result;

                if (
                    !data ||
                    typeof data !== 'object' ||
                    data.request_id !== target ||
                    data.scope !== scope ||
                    !Number.isSafeInteger(data.changed) ||
                    !Number.isSafeInteger(data.skipped) ||
                    data.changed < 0 ||
                    data.skipped < 0 ||
                    data.changed + data.skipped !== items.length ||
                    !Array.isArray(data.items) ||
                    data.items.length !== items.length ||
                    typeof data.effective_at !== 'string' ||
                    !Number.isFinite(Date.parse(data.effective_at))
                ) {
                    throw new Error(
                        'Invalid direct rate result'
                    );
                }

                const returned = new Set<string>();
                let changed = 0;

                for (const item of data.items) {
                    if (
                        !item ||
                        typeof item.resource_id !== 'string' ||
                        !seen.has(item.resource_id) ||
                        returned.has(item.resource_id) ||
                        typeof item.changed !== 'boolean'
                    ) {
                        throw new Error(
                            'Invalid assignment result'
                        );
                    }

                    returned.add(item.resource_id);

                    if (item.changed) {
                        if (
                            typeof item.assignment_id !== 'string' ||
                            !UUID.test(item.assignment_id)
                        ) {
                            throw new Error(
                                'Invalid assignment identity'
                            );
                        }

                        changed++;
                    }
                }

                if (changed !== data.changed) {
                    throw new Error(
                        'Invalid changed count'
                    );
                }

                return data;
            });
        } catch (e: any) {
            switch (e?.code) {
                case '42501':
                    throw new ForbiddenException();

                case '22023':
                case '22P02':
                case '22003':
                case '22001':
                    throw new BadRequestException(
                        'Invalid direct rate request'
                    );

                case 'P0002':
                    throw new NotFoundException(
                        'Tariff resource not found'
                    );

                case '40001':
                case '55000':
                case '23505':
                case '23503':
                case '23P01':
                case '23514':
                case '40P01':
                case '55P03':
                    throw new ConflictException(
                        'Rate conflict. Refresh configuration.'
                    );

                default:
                    throw new ServiceUnavailableException(
                        'Direct rate operation unavailable'
                    );
            }
        } finally {
            key.fill(0);
        }
    }

    async signed(
        r: any,
        id: string,
        scope: Scope,
        operation: Operation,
        fields: Record<string,unknown> = {}
    ) {
        const permission =
            operation === 'create'
                ? 'tariff.create'
                : operation === 'delete'
                    ? 'tariff.delete'
                    : operation === 'view'
                        ? 'tariff.view'
                        : 'tariff.update';

        const identity = access(
            r,'tariff.view',permission
        );

        const actor =
            String(identity.id).toLowerCase();

        const sid =
            String(identity.sid).toLowerCase();

        const target = validId(id);
        const nonce = randomUUID();

        const keyHex =
            process.env.IAM_SIGNING_KEY_HEX ?? '';

        if (!/^[0-9a-fA-F]{64}$/.test(keyHex)) {
            throw new ServiceUnavailableException(
                'Tariff authorization unavailable'
            );
        }

        const key = Buffer.from(keyHex,'hex');

        const payload = {
            ...fields,
            operation,
            scope
        };

        const serialized = JSON.stringify(payload);

        try {
            return await this.db.transaction(async c => {
                const canonical = await c.query(
                    `SELECT
                        encode(
                            public.digest(
                                convert_to(
                                    ($1::jsonb)::text,
                                    'UTF8'
                                ),
                                'sha256'
                            ),
                            'hex'
                        ) AS hash,
                        (
                            floor(
                                extract(
                                    epoch FROM clock_timestamp()
                                )
                            )::bigint + 25
                        )::text AS expiry`,
                    [serialized]
                );

                const row = canonical.rows[0];

                const message = [
                    'inventory:tariff.operation',
                    actor,
                    sid,
                    row.expiry,
                    nonce,
                    target,
                    row.hash
                ].join('|');

                const signature = createHmac(
                    'sha256',key
                ).update(
                    message,'utf8'
                ).digest('hex');

                const result = await c.query(
                    `SELECT public.dg_tariff_signed(
                        $1::uuid,
                        $2::uuid,
                        $3::bigint,
                        $4::text,
                        $5::uuid,
                        $6::uuid,
                        $7::jsonb
                    ) AS result`,
                    [
                        actor,
                        sid,
                        row.expiry,
                        signature,
                        nonce,
                        target,
                        serialized
                    ]
                );

                const data = result.rows[0]?.result;

                if (
                    !data ||
                    typeof data !== 'object' ||
                    !REVISION.test(
                        String(data.revision ?? '')
                    )
                ) {
                    throw new Error(
                        'Invalid tariff result'
                    );
                }

                if (
                    scope === 'master' &&
                    data.id !== target
                ) {
                    throw new Error(
                        'Invalid tariff identity'
                    );
                }

                if (
                    scope !== 'master' &&
                    (
                        data.scope !== scope ||
                        data.resource_id !== target
                    )
                ) {
                    throw new Error(
                        'Invalid assignment identity'
                    );
                }

                return data;
            });
        } catch (e: any) {
            switch (e?.code) {
                case '42501':
                    throw new ForbiddenException();

                case '22023':
                case '22P02':
                case '22003':
                case '22001':
                    throw new BadRequestException(
                        'Invalid tariff request'
                    );

                case 'P0002':
                    throw new NotFoundException(
                        'Tariff or resource not found'
                    );

                case '40001':
                case '55000':
                case '23505':
                case '23503':
                case '23P01':
                case '23514':
                    throw new ConflictException(
                        'Tariff conflict. Refresh configuration.'
                    );

                default:
                    throw new ServiceUnavailableException(
                        'Tariff operation unavailable'
                    );
            }
        } finally {
            key.fill(0);
        }
    }
}

@Controller('tariffs')
@UseGuards(AuthenticationGuard,PermissionGuard)
export class SignedTariffsController {
    constructor(
        private readonly s: SignedTariffService
    ) {}

    @Get()
    @Header('Cache-Control','no-store')
    @RequirePermissions('tariff.view')
    list(@Req() r: any,@Query() q: any) {
        return this.s.list(r,q);
    }

    @Post('direct-rate')
    @Header('Cache-Control','no-store')
    @RequirePermissions('tariff.view','tariff.update')
    directRate(
        @Req() r: any,
        @Body() body: any
    ) {
        return this.s.directRate(r,body);
    }

    @Get('effective/:connectorId')
    @Header('Cache-Control','no-store')
    @RequirePermissions('tariff.view')
    effective(
        @Req() r: any,
        @Param('connectorId',ParseUUIDPipe) id: string
    ) {
        return this.s.effective(r,id);
    }

    @Get('assignments/:scope/:id/history')
    @Header('Cache-Control','no-store')
    @RequirePermissions('tariff.view')
    history(
        @Req() r: any,
        @Param('scope') scope: string,
        @Param('id',ParseUUIDPipe) id: string,
        @Query() q: any
    ) {
        return this.s.history(
            r,resourceScope(scope),id,q
        );
    }

    @Get('assignments/:scope/:id')
    @Header('Cache-Control','no-store')
    @RequirePermissions('tariff.view')
    assignment(
        @Req() r: any,
        @Param('scope') scope: string,
        @Param('id',ParseUUIDPipe) id: string
    ) {
        return this.s.signed(
            r,id,resourceScope(scope),'view'
        );
    }

    @Post('assignments/:scope/:id')
    @Header('Cache-Control','no-store')
    @RequirePermissions('tariff.view','tariff.update')
    assign(
        @Req() r: any,
        @Param('scope') scope: string,
        @Param('id',ParseUUIDPipe) id: string,
        @Body() body: any
    ) {
        exactBody(body,[
            'operation',
            'tariff_id',
            'expected_revision',
            'confirm'
        ]);

        if (
            !['assign','replace'].includes(body.operation)
        ) {
            throw new BadRequestException(
                'Invalid assignment operation'
            );
        }

        return this.s.signed(
            r,
            id,
            resourceScope(scope),
            body.operation,
            {
                tariff_id: validId(body.tariff_id),
                expected_revision: revision(body)
            }
        );
    }

    @Delete('assignments/:scope/:id')
    @Header('Cache-Control','no-store')
    @RequirePermissions('tariff.view','tariff.update')
    unassign(
        @Req() r: any,
        @Param('scope') scope: string,
        @Param('id',ParseUUIDPipe) id: string,
        @Body() body: any
    ) {
        exactBody(body,[
            'expected_revision','confirm'
        ]);

        return this.s.signed(
            r,
            id,
            resourceScope(scope),
            'unassign',
            {
                expected_revision: revision(body)
            }
        );
    }

    @Post()
    @Header('Cache-Control','no-store')
    @RequirePermissions('tariff.view','tariff.create')
    create(
        @Req() r: any,
        @Body() body: any
    ) {
        exactBody(body,[
            'tariff_code',
            'tariff_name',
            'price_per_kwh',
            'description',
            'confirm'
        ]);

        if (
            body.confirm !== true ||
            typeof body.tariff_code !== 'string' ||
            !/^[A-Z0-9][A-Z0-9._-]{0,49}$/.test(
                body.tariff_code.trim().toUpperCase()
            ) ||
            !Number.isSafeInteger(body.price_per_kwh) ||
            body.price_per_kwh < 1 ||
            body.price_per_kwh > 9999999999
        ) {
            throw new BadRequestException(
                'Invalid tariff code or rate'
            );
        }

        return this.s.signed(
            r,
            randomUUID(),
            'master',
            'create',
            {
                ...textFields(body),
                tariff_code:
                    body.tariff_code.trim().toUpperCase(),
                price_per_kwh: body.price_per_kwh
            }
        );
    }

    @Get(':id')
    @Header('Cache-Control','no-store')
    @RequirePermissions('tariff.view')
    detail(
        @Req() r: any,
        @Param('id',ParseUUIDPipe) id: string
    ) {
        return this.s.signed(
            r,id,'master','view'
        );
    }

    @Patch(':id')
    @Header('Cache-Control','no-store')
    @RequirePermissions('tariff.view','tariff.update')
    edit(
        @Req() r: any,
        @Param('id',ParseUUIDPipe) id: string,
        @Body() body: any
    ) {
        exactBody(body,[
            'tariff_name',
            'description',
            'expected_revision',
            'confirm'
        ]);

        return this.s.signed(
            r,
            id,
            'master',
            'edit',
            {
                ...textFields(body),
                expected_revision: revision(body)
            }
        );
    }

    @Patch(':id/status')
    @Header('Cache-Control','no-store')
    @RequirePermissions('tariff.view','tariff.update')
    status(
        @Req() r: any,
        @Param('id',ParseUUIDPipe) id: string,
        @Body() body: any
    ) {
        exactBody(body,[
            'status',
            'expected_revision',
            'confirm'
        ]);

        if (
            !['active','inactive'].includes(body.status)
        ) {
            throw new BadRequestException(
                'Invalid tariff status'
            );
        }

        return this.s.signed(
            r,
            id,
            'master',
            body.status === 'active'
                ? 'activate'
                : 'deactivate',
            {
                expected_revision: revision(body)
            }
        );
    }

    @Delete(':id')
    @Header('Cache-Control','no-store')
    @RequirePermissions('tariff.view','tariff.delete')
    remove(
        @Req() r: any,
        @Param('id',ParseUUIDPipe) id: string,
        @Body() body: any
    ) {
        exactBody(body,[
            'expected_revision','confirm'
        ]);

        return this.s.signed(
            r,
            id,
            'master',
            'delete',
            {
                expected_revision: revision(body)
            }
        );
    }
}