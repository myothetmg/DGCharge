import {
    BadRequestException,
    Controller,
    ForbiddenException,
    Get,
    Header,
    Injectable,
    NotFoundException,
    Param,
    ParseUUIDPipe,
    Query,
    Req,
    ServiceUnavailableException,
    UseGuards
} from '@nestjs/common';

import {
    AuthenticationGuard,
    PermissionGuard,
    RequirePermissions,
    ScopeService
} from '../auth/guards';

import { Database } from '../../core/database';

// DGCHARGE_AVAILABILITY_API_V1

type ResourceKind =
    | 'station'
    | 'charger'
    | 'connector';

interface StaffIdentity {
    id: string;
    account_type: string;
    roles: string[];
    permissions: string[];
}

interface ResourceReference {
    resource_id: string;
    station_id: string;
}

interface AvailabilityRow {
    station_id: string;
    charger_id: string;
    evse_id: string | null;
    connector_id: string;

    station_status: string;
    charger_manual_status: string;
    evse_status: string | null;

    protocol_version: string | null;

    connection_state: string;
    registration_state: string;

    charger_current_status: string | null;
    reported_status: string | null;
    current_status: string;
    effective_status: string;

    is_available: boolean;

    has_active_session: boolean;
    evse_busy: boolean;
    has_reservation: boolean;
    evse_reserved: boolean;
    sibling_connector_busy: boolean;

    tariff_id: string | null;
    tariff_assignment_id: string | null;
    price_per_kwh: string | number | null;
    currency_code: string | null;

    status_reported_at: Date | string | null;
    status_received_at: Date | string | null;
    resolved_at: Date | string;
}

const RESOURCE_SQL: Record<ResourceKind, string> = {
    station: `
        SELECT
            s.id AS resource_id,
            s.id AS station_id
        FROM public.stations s
        WHERE s.id = $1::uuid
          AND s.deleted_at IS NULL
    `,

    charger: `
        SELECT
            ch.id AS resource_id,
            ch.station_id
        FROM public.chargers ch
        JOIN public.stations s
          ON s.id = ch.station_id
        WHERE ch.id = $1::uuid
          AND ch.deleted_at IS NULL
          AND s.deleted_at IS NULL
    `,

    connector: `
        SELECT
            c.id AS resource_id,
            ch.station_id
        FROM public.connectors c
        JOIN public.chargers ch
          ON ch.id = c.charger_id
        JOIN public.stations s
          ON s.id = ch.station_id
        WHERE c.id = $1::uuid
          AND ch.deleted_at IS NULL
          AND s.deleted_at IS NULL
    `
};

const RESOURCE_FILTER: Record<ResourceKind, string> = {
    station: 'ch.station_id = $1::uuid',
    charger: 'ch.id = $1::uuid',
    connector: 'c.id = $1::uuid'
};

function paginationValue(
    value: unknown,
    fallback: number,
    maximum: number
): number {
    if (value === undefined) {
        return fallback;
    }

    if (
        typeof value !== 'string' ||
        !/^[1-9][0-9]{0,6}$/.test(value)
    ) {
        throw new BadRequestException(
            'Invalid pagination'
        );
    }

    const parsed = Number(value);

    if (
        !Number.isSafeInteger(parsed) ||
        parsed < 1 ||
        parsed > maximum
    ) {
        throw new BadRequestException(
            'Invalid pagination'
        );
    }

    return parsed;
}

@Injectable()
export class AvailabilityService {

    constructor(
        private readonly db: Database,
        private readonly scope: ScopeService
    ) {}

    private staff(request: any): StaffIdentity {

        const identity = request?.identity;

        if (
            identity?.account_type !== 'application_user' ||
            typeof identity.id !== 'string' ||
            !Array.isArray(identity.roles) ||
            !Array.isArray(identity.permissions)
        ) {
            throw new ForbiddenException(
                'Staff account required'
            );
        }

        return identity;
    }

    private async authorize(
        request: any,
        kind: ResourceKind,
        id: string
    ): Promise<ResourceReference> {

        const identity = this.staff(request);

        // Validate selected station access before
        // returning station-level information.
        if (kind === 'station') {
            await this.scope.assertAssigned(
                identity,
                'station',
                id
            );
        }

        const result =
            await this.db.query<ResourceReference>(
                RESOURCE_SQL[kind],
                [id]
            );

        if (result.rows.length === 0) {
            throw new NotFoundException(
                'Resource not found'
            );
        }

        if (result.rows.length !== 1) {
            throw new ServiceUnavailableException(
                'Invalid resource mapping'
            );
        }

        const resource = result.rows[0];

        if (kind !== 'station') {
            await this.scope.assertAssigned(
                identity,
                'station',
                resource.station_id
            );
        }

        return resource;
    }

    private mapRow(
        row: AvailabilityRow,
        expectedStation: string
    ) {

        if (
            row.station_id !== expectedStation ||
            typeof row.connector_id !== 'string' ||
            typeof row.charger_id !== 'string' ||
            typeof row.effective_status !== 'string' ||
            typeof row.is_available !== 'boolean'
        ) {
            throw new ServiceUnavailableException(
                'Invalid availability result'
            );
        }

        const price =
            row.price_per_kwh === null
                ? null
                : Number(row.price_per_kwh);

        if (
            price !== null &&
            (
                !Number.isSafeInteger(price) ||
                price <= 0
            )
        ) {
            throw new ServiceUnavailableException(
                'Invalid tariff result'
            );
        }

        const tariff =
            row.tariff_id !== null &&
            row.tariff_assignment_id !== null &&
            price !== null &&
            row.currency_code === 'MMK'
                ? {
                    tariff_id: row.tariff_id,
                    tariff_assignment_id:
                        row.tariff_assignment_id,
                    price_per_kwh: price,
                    currency_code: row.currency_code
                }
                : null;

        // Fail closed if an available result has
        // no valid connector tariff.
        if (row.is_available && tariff === null) {
            throw new ServiceUnavailableException(
                'Inconsistent availability result'
            );
        }

        return {
            station_id: row.station_id,
            charger_id: row.charger_id,
            evse_id: row.evse_id,
            connector_id: row.connector_id,

            station_status: row.station_status,
            charger_manual_status:
                row.charger_manual_status,
            evse_status: row.evse_status,

            protocol_version: row.protocol_version,

            connection_state: row.connection_state,
            registration_state: row.registration_state,

            charger_current_status:
                row.charger_current_status,
            reported_status: row.reported_status,
            current_status: row.current_status,
            effective_status: row.effective_status,

            is_available: row.is_available,

            has_active_session: row.has_active_session,
            evse_busy: row.evse_busy,
            has_reservation: row.has_reservation,
            evse_reserved: row.evse_reserved,
            sibling_connector_busy:
                row.sibling_connector_busy,

            tariff,

            status_reported_at:
                row.status_reported_at,
            status_received_at:
                row.status_received_at,
            resolved_at: row.resolved_at
        };
    }

    async connector(
        request: any,
        id: string
    ) {

        const resource = await this.authorize(
            request,
            'connector',
            id
        );

        const result =
            await this.db.query<AvailabilityRow>(
                `
                SELECT a.*
                FROM public.connectors c
                JOIN public.chargers ch
                  ON ch.id = c.charger_id
                JOIN public.stations s
                  ON s.id = ch.station_id
                CROSS JOIN LATERAL
                    public.dg_resolve_connector_availability(
                        c.id
                    ) a
                WHERE c.id = $1::uuid
                  AND ch.station_id = $2::uuid
                  AND ch.deleted_at IS NULL
                  AND s.deleted_at IS NULL
                `,
                [id, resource.station_id]
            );

        if (
            result.rows.length !== 1 ||
            result.rows[0].connector_id !==
                id.toLowerCase()
        ) {
            throw new ServiceUnavailableException(
                'Connector availability unavailable'
            );
        }

        return this.mapRow(
            result.rows[0],
            resource.station_id
        );
    }

    async list(
        request: any,
        kind: 'station' | 'charger',
        id: string,
        query: Record<string, unknown>
    ) {

        const resource = await this.authorize(
            request,
            kind,
            id
        );

        const page = paginationValue(
            query.page,
            1,
            1000000
        );

        const limit = paginationValue(
            query.limit,
            50,
            100
        );

        const offset = (page - 1) * limit;

        const filter = RESOURCE_FILTER[kind];

        const result = await this.db.transaction(
            async client => {

                await client.query(
                    'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY'
                );

                const countResult = await client.query(
                    `
                    SELECT count(*)::int AS total
                    FROM public.connectors c
                    JOIN public.chargers ch
                      ON ch.id = c.charger_id
                    JOIN public.stations s
                      ON s.id = ch.station_id
                    WHERE ${filter}
                      AND ch.station_id = $2::uuid
                      AND ch.deleted_at IS NULL
                      AND s.deleted_at IS NULL
                    `,
                    [id, resource.station_id]
                );

                const total =
                    Number(countResult.rows[0]?.total);

                if (
                    !Number.isSafeInteger(total) ||
                    total < 0
                ) {
                    throw new ServiceUnavailableException(
                        'Invalid connector count'
                    );
                }

                const rows =
                    await client.query<AvailabilityRow>(
                        `
                        WITH selected AS MATERIALIZED (
                            SELECT
                                c.id,
                                ch.id AS charger_id,
                                c.connector_number
                            FROM public.connectors c
                            JOIN public.chargers ch
                              ON ch.id = c.charger_id
                            JOIN public.stations s
                              ON s.id = ch.station_id
                            WHERE ${filter}
                              AND ch.station_id = $2::uuid
                              AND ch.deleted_at IS NULL
                              AND s.deleted_at IS NULL
                            ORDER BY
                                ch.id,
                                c.connector_number,
                                c.id
                            LIMIT $3 OFFSET $4
                        )
                        SELECT a.*
                        FROM selected x
                        CROSS JOIN LATERAL
                            public.dg_resolve_connector_availability(
                                x.id
                            ) a
                        ORDER BY
                            x.charger_id,
                            x.connector_number,
                            x.id
                        `,
                        [
                            id,
                            resource.station_id,
                            limit,
                            offset
                        ]
                    );

                const expected = Math.min(
                    limit,
                    Math.max(0, total - offset)
                );

                if (
                    rows.rows.length !== expected ||
                    new Set(
                        rows.rows.map(
                            row => row.connector_id
                        )
                    ).size !== expected
                ) {
                    throw new ServiceUnavailableException(
                        'Incomplete availability result'
                    );
                }

                return {
                    total,
                    rows: rows.rows
                };
            }
        );

        const items = result.rows.map(
            row => this.mapRow(
                row,
                resource.station_id
            )
        );

        return {
            resource_type: kind,
            resource_id: resource.resource_id,
            station_id: resource.station_id,

            items,

            page,
            limit,
            total: result.total,
            total_pages: Math.ceil(
                result.total / limit
            ),

            page_summary: {
                total_connectors: items.length,
                available_connectors: items.filter(
                    item => item.is_available
                ).length,
                unavailable_connectors: items.filter(
                    item => !item.is_available
                ).length
            }
        };
    }
}

@Controller()
@UseGuards(
    AuthenticationGuard,
    PermissionGuard
)
export class AvailabilityController {

    constructor(
        private readonly service: AvailabilityService
    ) {}

    @Get('stations/:id/availability')
    @Header('Cache-Control', 'no-store')
    @RequirePermissions(
        'station.view',
        'charger.view',
        'evse.view',
        'connector.view',
        'tariff.view'
    )
    station(
        @Req() request: any,
        @Param('id', ParseUUIDPipe) id: string,
        @Query() query: Record<string, unknown>
    ) {
        return this.service.list(
            request,
            'station',
            id,
            query
        );
    }

    @Get('chargers/:id/availability')
    @Header('Cache-Control', 'no-store')
    @RequirePermissions(
        'station.view',
        'charger.view',
        'evse.view',
        'connector.view',
        'tariff.view'
    )
    charger(
        @Req() request: any,
        @Param('id', ParseUUIDPipe) id: string,
        @Query() query: Record<string, unknown>
    ) {
        return this.service.list(
            request,
            'charger',
            id,
            query
        );
    }

    @Get('connectors/:id/availability')
    @Header('Cache-Control', 'no-store')
    @RequirePermissions(
        'station.view',
        'charger.view',
        'evse.view',
        'connector.view',
        'tariff.view'
    )
    connector(
        @Req() request: any,
        @Param('id', ParseUUIDPipe) id: string
    ) {
        return this.service.connector(
            request,
            id
        );
    }
}