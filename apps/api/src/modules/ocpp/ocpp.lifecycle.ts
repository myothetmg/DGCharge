// DGCHARGE_OCPP_ATOMIC_PERSISTENCE_V1
import { Injectable } from '@nestjs/common';

import { OcppDatabase } from './ocpp.database';

import { AuthenticatedCharger } from './ocpp.auth';

// DGCHARGE_OCPP_LIFECYCLE_SERVICE_V1

export type OcppDisconnectReason =
    | 'socket_closed'
    | 'socket_error'
    | 'upgrade_failed'
    | 'heartbeat_timeout'
    | 'credential_revoked'
    | 'gateway_shutdown'
    | 'lease_expired'
    | 'protocol_error';

@Injectable()
export class OcppLifecycle {

    constructor(
        private readonly db: OcppDatabase
    ) {}

    async open(
        charger: AuthenticatedCharger,
        id: string,
        address: string
    ): Promise<void> {

        if (
            charger.deviceType !== 'simulator' ||
            ![
                '127.0.0.1',
                '::1',
                '::ffff:127.0.0.1'
            ].includes(address)
        ) {
            throw new Error(
                'Lifecycle access denied'
            );
        }

        const r = await this.db.query<{
            connection_id: string;
        }>(
            `SELECT public.dg_ocpp_connection_open(
                $1::uuid,
                $2::uuid,
                $3::uuid,
                $4::text,
                $5::text,
                $6::inet
            ) AS connection_id`,
            [
                charger.ocppChargerId,
                charger.credentialId,
                id,
                charger.identity,
                charger.protocol,
                address
            ]
        );

        if (
            r.rows.length !== 1 ||
            r.rows[0].connection_id !== id
        ) {
            throw new Error(
                'Connection persistence failed'
            );
        }
    }

    async close(
        id: string,
        reason: OcppDisconnectReason
    ): Promise<boolean> {

        const r = await this.db.query<{
            closed: boolean;
        }>(
            `SELECT public.dg_ocpp_connection_close(
                $1::uuid,
                $2::text
            ) AS closed`,
            [id, reason]
        );

        if (
            r.rows.length !== 1 ||
            typeof r.rows[0].closed !== 'boolean'
        ) {
            throw new Error(
                'Connection close failed'
            );
        }

        return r.rows[0].closed;
    }

    async touch(
        id: string
    ): Promise<boolean> {

        const r = await this.db.query<{
            valid: boolean;
        }>(
            `SELECT public.dg_ocpp_connection_touch(
                $1::uuid
            ) AS valid`,
            [id]
        );

        if (
            r.rows.length !== 1 ||
            typeof r.rows[0].valid !== 'boolean'
        ) {
            throw new Error(
                'Lease validation failed'
            );
        }

        return r.rows[0].valid;
    }

    async recover(): Promise<number> {

        const r = await this.db.query<{
            recovered: number;
        }>(
            `SELECT public.dg_ocpp_connection_recover()
                AS recovered`
        );

        const count = r.rows[0]?.recovered;

        if (
            r.rows.length !== 1 ||
            !Number.isSafeInteger(count) ||
            count < 0 ||
            count > 100
        ) {
            throw new Error(
                'Connection recovery failed'
            );
        }

        return count;
    }

    // DGCHARGE_OCPP_BOOT_HEARTBEAT_SERVICE_V1

    private readPersistenceTime(
        value: unknown
    ): Date {

        if (
            !(value instanceof Date) &&
            typeof value !== 'string'
        ) {
            throw new Error(
                'Invalid persistence timestamp'
            );
        }

        const result =
            value instanceof Date
                ? value
                : new Date(value);

        if (!Number.isFinite(result.getTime())) {
            throw new Error(
                'Invalid persistence timestamp'
            );
        }

        return result;
    }

    async persistBoot(
        charger: AuthenticatedCharger,
        connectionId: string,
        messageId: string,
        metadata: {
            vendor: string;
            model: string;
            firmware: string | null;
            serial: string | null;
        }
    ): Promise<Date> {

        if (charger.deviceType !== 'simulator') {
            throw new Error(
                'Boot persistence denied'
            );
        }

        const result = await this.db.query<{
            persisted_at: Date;
        }>(
            `SELECT public.dg_ocpp_boot_authorized(
                $1::uuid,
                $9::uuid,
                $10::uuid,
                $11::integer,
                $2::text,
                $3::text,
                $4::text,
                $5::text,
                $6::text,
                $7::text,
                $8::text
            ) AS persisted_at`,
            [
                connectionId,
                charger.identity,
                charger.protocol,
                messageId,
                metadata.vendor,
                metadata.model,
                metadata.firmware,
                metadata.serial,
                charger.ocppChargerId,
                charger.credentialId,
                charger.credentialVersion
            ]
        );

        if (result.rows.length !== 1) {
            throw new Error(
                'Boot persistence failed'
            );
        }

        return this.readPersistenceTime(
            result.rows[0].persisted_at
        );
    }

    async persistHeartbeat(
        charger: AuthenticatedCharger,
        connectionId: string,
        messageId: string
    ): Promise<Date> {

        if (charger.deviceType !== 'simulator') {
            throw new Error(
                'Heartbeat persistence denied'
            );
        }

        const result = await this.db.query<{
            persisted_at: Date;
        }>(
            `SELECT public.dg_ocpp_heartbeat_authorized(
                $1::uuid,
                $5::uuid,
                $6::uuid,
                $7::integer,
                $2::text,
                $3::text,
                $4::text
            ) AS persisted_at`,
            [
                connectionId,
                charger.identity,
                charger.protocol,
                messageId,
                charger.ocppChargerId,
                charger.credentialId,
                charger.credentialVersion
            ]
        );

        if (result.rows.length !== 1) {
            throw new Error(
                'Heartbeat persistence failed'
            );
        }

        return this.readPersistenceTime(
            result.rows[0].persisted_at
        );
    }


    // DGCHARGE_OCPP_STATUS_PERSISTENCE_SERVICE_V1

    async persistStatus(
        charger: AuthenticatedCharger,
        connectionId: string,
        messageId: string,
        status: {
            evseNumber: number | null;
            connectorNumber: number;
            status: string;
            errorCode: string | null;
            info: string | null;
            reportedAt: string | null;
        }
    ): Promise<Date> {

        if (
            charger.deviceType !== 'simulator' ||
            !Number.isSafeInteger(
                charger.credentialVersion
            ) ||
            charger.credentialVersion < 1
        ) {
            throw new Error(
                'Status persistence denied'
            );
        }

        const result = await this.db.query<{
            persisted_at: Date;
        }>(
            `SELECT public.dg_ocpp_status_authorized(
                $1::uuid,
                $2::uuid,
                $3::uuid,
                $4::integer,
                $5::text,
                $6::text,
                $7::text,
                $8::integer,
                $9::integer,
                $10::text,
                $11::text,
                $12::text,
                $13::timestamptz
            ) AS persisted_at`,
            [
                connectionId,
                charger.ocppChargerId,
                charger.credentialId,
                charger.credentialVersion,
                charger.identity,
                charger.protocol,
                messageId,
                status.evseNumber,
                status.connectorNumber,
                status.status,
                status.errorCode,
                status.info,
                status.reportedAt
            ]
        );

        if (result.rows.length !== 1) {
            throw new Error(
                'Status persistence failed'
            );
        }

        return this.readPersistenceTime(
            result.rows[0].persisted_at
        );
    }

    // DGCHARGE_OCPP_CONNECTION_AUTHORIZATION_SERVICE_V1

    async authorize(
        charger: AuthenticatedCharger,
        connectionId: string
    ): Promise<boolean> {

        if (
            charger.deviceType !== 'simulator' ||
            !Number.isSafeInteger(
                charger.credentialVersion
            ) ||
            charger.credentialVersion < 1
        ) {
            return false;
        }

        const result = await this.db.query<{
            authorized: boolean;
        }>(
            `SELECT public.dg_ocpp_connection_authorize(
                $1::uuid,
                $2::uuid,
                $3::uuid,
                $4::integer,
                $5::text,
                $6::text
            ) AS authorized`,
            [
                connectionId,
                charger.ocppChargerId,
                charger.credentialId,
                charger.credentialVersion,
                charger.identity,
                charger.protocol
            ]
        );

        return (
            result.rows.length === 1 &&
            result.rows[0].authorized === true
        );
    }

}
