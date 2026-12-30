import { Injectable } from '@nestjs/common';

import { IncomingMessage } from 'node:http';

import { TLSSocket } from 'node:tls';

import {
    verify,
    hash,
    argon2id
} from 'argon2';

import { randomBytes } from 'node:crypto';

import { OcppDatabase } from './ocpp.database';

import { OcppProtocol } from './ocpp.types';

interface CredentialRow {

    ocpp_charger_id: string;

    charger_id: string;

    credential_id: string;

    credential_version: number;

    password_hash: string;

    device_type: string;

    protocol_version: string;

    manual_status: string;

    station_status: string;
}

export interface AuthenticatedCharger {

    ocppChargerId: string;

    chargerId: string;

    credentialId: string;

    credentialVersion: number;

    identity: string;

    protocol: OcppProtocol;

    deviceType: 'physical' | 'simulator';

    manualStatus: string;

    stationStatus: string;

    secureTransport: boolean;
}

export type OcppAuthResult =
    | {
        ok: true;
        charger: AuthenticatedCharger;
    }
    | {
        ok: false;
        status: 401 | 429 | 503;
    };

interface RateBucket {

    count: number;

    expiresAt: number;
}

@Injectable()
export class OcppAuth {

    private readonly uuidPattern =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    private readonly passwordPattern =
        /^[A-Za-z0-9_-]{43}$/;

    private readonly buckets =
        new Map<string, RateBucket>();

    private globalBucket: RateBucket = {
        count: 0,
        expiresAt: 0
    };

    private inFlight = 0;

    private dummyHash?: Promise<string>;

    private readonly maxConcurrent = 2;

    private readonly maxBuckets = 2048;

    private readonly windowMs = 60000;

    private readonly maxPerIp = 20;

    private readonly maxGlobal = 120;

    constructor(
        private readonly db: OcppDatabase
    ) {}

    private isLoopback(
        address: string
    ): boolean {

        return address === '127.0.0.1' ||
               address === '::1' ||
               address === '::ffff:127.0.0.1';
    }

    private isSecure(
        request: IncomingMessage
    ): boolean {

        return request.socket instanceof TLSSocket &&
               request.socket.encrypted === true;
    }

    private allowAttempt(
        address: string
    ): boolean {

        const now = Date.now();

        if (
            this.globalBucket.expiresAt <= now
        ) {

            this.globalBucket = {
                count: 0,
                expiresAt: now + this.windowMs
            };
        }

        if (
            this.globalBucket.count >=
                this.maxGlobal
        ) {
            return false;
        }

        this.globalBucket.count++;

        for (
            const [key, bucket]
            of this.buckets
        ) {

            if (bucket.expiresAt <= now) {

                this.buckets.delete(key);

            }
        }

        let bucket = this.buckets.get(address);

        if (!bucket) {

            if (
                this.buckets.size >=
                    this.maxBuckets
            ) {
                return false;
            }

            bucket = {
                count: 0,
                expiresAt: now + this.windowMs
            };

            this.buckets.set(
                address,
                bucket
            );
        }

        if (
            bucket.count >= this.maxPerIp
        ) {
            return false;
        }

        bucket.count++;

        return true;
    }

    private readPassword(
        request: IncomingMessage,
        identity: string
    ): string | null {

        const authorization =
            request.headers.authorization;

        if (
            typeof authorization !== 'string' ||
            authorization.length > 512
        ) {
            return null;
        }

        const match =
            /^Basic ([A-Za-z0-9+/]+={0,2})$/i
                .exec(authorization);

        if (!match) {
            return null;
        }

        let decoded: Buffer | undefined;

        try {

            decoded = Buffer.from(
                match[1],
                'base64'
            );

            if (
                decoded.toString('base64') !==
                    match[1]
            ) {
                return null;
            }

            const value =
                decoded.toString('utf8');

            const separator =
                value.indexOf(':');

            if (separator < 1) {
                return null;
            }

            const username =
                value.slice(0, separator);

            const password =
                value.slice(separator + 1);

            if (
                username !== identity ||
                !this.passwordPattern.test(password)
            ) {
                return null;
            }

            return password;

        } finally {

            decoded?.fill(0);

        }
    }

    private validHash(
        value: unknown
    ): value is string {

        return typeof value === 'string' &&
            value.length <= 256 &&
            /^\$argon2id\$v=19\$m=65536,t=3,p=1\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/
                .test(value);
    }

    private getDummyHash(): Promise<string> {

        if (!this.dummyHash) {

            this.dummyHash = hash(
                randomBytes(32),
                {
                    type: argon2id,
                    memoryCost: 65536,
                    timeCost: 3,
                    parallelism: 1,
                    hashLength: 32
                }
            ).catch(() => {

                this.dummyHash = undefined;

                throw new Error(
                    'Authentication unavailable'
                );

            });
        }

        return this.dummyHash;
    }

    private async lookup(
        identity: string,
        protocol: OcppProtocol,
        secure: boolean
    ): Promise<CredentialRow | null> {

        const result =
            await this.db.query<CredentialRow>(
                `SELECT *
                 FROM public.dg_ocpp_gateway_auth_lookup(
                     $1::text,
                     $2::text,
                     $3::boolean
                 )`,
                [
                    identity,
                    protocol,
                    secure
                ]
            );

        if (result.rows.length === 0) {
            return null;
        }

        if (result.rows.length !== 1) {

            throw new Error(
                'Unexpected credential result'
            );
        }

        const row = result.rows[0];

        if (
            !this.uuidPattern.test(
                row.ocpp_charger_id
            ) ||
            !this.uuidPattern.test(
                row.charger_id
            ) ||
            !this.uuidPattern.test(
                row.credential_id
            ) ||
            !Number.isSafeInteger(
                row.credential_version
            ) ||
            row.credential_version < 1 ||
            !this.validHash(row.password_hash) ||
            !['physical', 'simulator']
                .includes(row.device_type) ||
            row.protocol_version !== (
                protocol === 'ocpp1.6'
                    ? '1.6J'
                    : '2.0.1'
            ) ||
            typeof row.manual_status !== 'string' ||
            typeof row.station_status !== 'string'
        ) {

            throw new Error(
                'Invalid credential result'
            );
        }

        return row;
    }

    private transportAllowed(
        row: CredentialRow,
        secure: boolean,
        address: string
    ): boolean {

        if (row.device_type === 'physical') {

            return secure;

        }

        return row.device_type === 'simulator' &&
            process.env.OCPP_SIMULATOR_ENABLED
                === 'true' &&
            this.isLoopback(address);
    }

    async authenticate(
        request: IncomingMessage,
        identity: string,
        protocol: OcppProtocol
    ): Promise<OcppAuthResult> {

        const address =
            request.socket.remoteAddress ?? '';

        const secure =
            this.isSecure(request);

        if (
            !address ||
            !this.allowAttempt(address)
        ) {

            return {
                ok: false,
                status: 429
            };
        }

        if (
            !secure &&
            !this.isLoopback(address)
        ) {

            return {
                ok: false,
                status: 401
            };
        }

        const password =
            this.readPassword(
                request,
                identity
            );

        if (!password) {

            return {
                ok: false,
                status: 401
            };
        }

        if (
            this.inFlight >=
                this.maxConcurrent
        ) {

            return {
                ok: false,
                status: 429
            };
        }

        this.inFlight++;

        try {

            const row = await this.lookup(
                identity,
                protocol,
                secure
            );

            const permitted =
                row !== null &&
                this.transportAllowed(
                    row,
                    secure,
                    address
                );

            const selectedHash =
                permitted && row
                    ? row.password_hash
                    : await this.getDummyHash();

            const verified = await verify(
                selectedHash,
                password
            );

            if (
                !verified ||
                !permitted ||
                !row
            ) {

                return {
                    ok: false,
                    status: 401
                };
            }

            // Re-read the active credential after
            // expensive password verification.

            const current =
                await this.lookup(
                    identity,
                    protocol,
                    secure
                );

            if (
                !current ||
                current.credential_id !==
                    row.credential_id ||
                current.credential_version !==
                    row.credential_version ||
                current.ocpp_charger_id !==
                    row.ocpp_charger_id ||
                current.charger_id !==
                    row.charger_id ||
                current.device_type !==
                    row.device_type ||
                current.password_hash !==
                    row.password_hash ||
                !this.transportAllowed(
                    current,
                    secure,
                    address
                )
            ) {

                return {
                    ok: false,
                    status: 401
                };
            }

            // Explicit allowlist.
            // Never return passwords or hashes.

            return {
                ok: true,
                charger: {

                    ocppChargerId:
                        current.ocpp_charger_id,

                    chargerId:
                        current.charger_id,

                    credentialId:
                        current.credential_id,

                    credentialVersion:
                        current.credential_version,

                    identity,

                    protocol,

                    deviceType:
                        current.device_type as
                            'physical' | 'simulator',

                    manualStatus:
                        current.manual_status,

                    stationStatus:
                        current.station_status,

                    secureTransport:
                        secure
                }
            };

        } catch {

            // Do not log raw errors,
            // request headers or credential rows.

            return {
                ok: false,
                status: 503
            };

        } finally {

            this.inFlight--;

        }
    }
}