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

import { Database } from '../../core/database';

import {
    AuthenticationGuard,
    PermissionGuard,
    RequirePermissions,
    ScopeService
} from '../auth/guards';

// DGCHARGE_OCPP_MONITORING_API_V1

interface MonitoringIdentity {
    id: string;
    account_type: string;
    roles: string[];
    permissions: string[];
}

const REQUIRED_PERMISSIONS = [
    'station.view',
    'charger.view',
    'evse.view',
    'connector.view',
    'tariff.view'
];

const SCOPED_CHARGERS = `
    WITH scoped_chargers AS (
        SELECT
            c.id,
            c.station_id,
            s.station_code,
            s.station_name,
            c.charger_code,
            c.charger_name,
            c.ocpp_version,
            c.max_power_kw,
            c.manual_status,
            o.identity AS ocpp_identity,
            o.connection_status::text AS connection_status,
            o.registration_status::text AS registration_status,
            o.last_connected_at,
            o.last_disconnected_at,
            o.last_heartbeat_at AS last_heartbeat_at,
            CASE
                WHEN o.connection_status::text
                    IN ('connected', 'online')
                    THEN 'online'
                WHEN o.connection_status::text
                    IN ('disconnected', 'offline')
                    THEN 'offline'
                ELSE 'unknown'
            END AS connection_state
        FROM public.chargers c
        JOIN public.stations s
            ON s.id = c.station_id
        LEFT JOIN public.ocpp_chargers o
            ON o.charger_id = c.id
        WHERE c.deleted_at IS NULL
          AND s.deleted_at IS NULL
          AND (
              $2::boolean
              OR EXISTS (
                  SELECT 1
                  FROM public.users u
                  WHERE u.id = $1::uuid
                    AND u.deleted_at IS NULL
                    AND u.status = 'active'
                    AND (
                        (
                            u.station_scope = 'selected'
                            AND EXISTS (
                                SELECT 1
                                FROM public.user_station_assignments a
                                WHERE a.user_id = u.id
                                  AND a.station_id = s.id
                                  AND a.revoked_at IS NULL
                            )
                        )
                        OR (
                            u.station_scope = 'all'
                            AND NOT EXISTS (
                                SELECT 1
                                FROM public.user_roles ur
                                JOIN public.roles r
                                    ON r.id = ur.role_id
                                WHERE ur.user_id = u.id
                                  AND r.role_code = 'site_attendant'
                                  AND (
                                      ur.expires_at IS NULL
                                      OR ur.expires_at > now()
                                  )
                            )
                        )
                    )
              )
          )
    )
`;

@Injectable()
export class OcppMonitoringService {

    constructor(
        private readonly db: Database,
        private readonly scope: ScopeService
    ) {}

    private staff(request: any): MonitoringIdentity {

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

        if (
            !REQUIRED_PERMISSIONS.every(
                permission =>
                    identity.permissions.includes(permission)
            )
        ) {
            throw new ForbiddenException(
                'Monitoring permission required'
            );
        }

        return identity;
    }

    private scopeArgs(identity: MonitoringIdentity) {
        return [
            identity.id,
            identity.roles.includes('root_admin')
        ];
    }

    private integer(
        value: unknown,
        fallback: number,
        maximum: number
    ): number {

        if (value === undefined) {
            return fallback;
        }

        if (
            typeof value !== 'string' ||
            !/^[1-9][0-9]*$/.test(value)
        ) {
            throw new BadRequestException(
                'Invalid pagination parameter'
            );
        }

        const number = Number(value);

        if (
            !Number.isSafeInteger(number) ||
            number > maximum
        ) {
            throw new BadRequestException(
                'Pagination parameter out of range'
            );
        }

        return number;
    }

    private search(value: unknown): string {

        if (value === undefined) {
            return '';
        }

        if (
            typeof value !== 'string' ||
            value.length > 150
        ) {
            throw new BadRequestException(
                'Invalid search parameter'
            );
        }

        return value.trim();
    }

    private connection(value: unknown): string {

        if (value === undefined) {
            return 'all';
        }

        if (
            typeof value !== 'string' ||
            ![
                'all',
                'online',
                'offline',
                'unknown'
            ].includes(value)
        ) {
            throw new BadRequestException(
                'Invalid connection filter'
            );
        }

        return value;
    }

    private station(value: unknown): string | null {

        if (value === undefined) {
            return null;
        }

        if (
            typeof value !== 'string' ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
        ) {
            throw new BadRequestException(
                'Invalid station identifier'
            );
        }

        return value;
    }

    async summary(request: any) {

        const identity = this.staff(request);
        const args = this.scopeArgs(identity);

        return this.db.transaction(async client => {

            await client.query(
                'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY'
            );

            const result = await client.query(
                `${SCOPED_CHARGERS}
                SELECT
                    count(*)::int AS total_chargers,
                    count(*) FILTER (
                        WHERE connection_state = 'online'
                    )::int AS online,
                    count(*) FILTER (
                        WHERE connection_state = 'offline'
                    )::int AS offline,
                    count(*) FILTER (
                        WHERE connection_state = 'unknown'
                    )::int AS unknown,
                    count(DISTINCT station_id)::int
                        AS stations_with_chargers
                FROM scoped_chargers
                `,
                args
            );

            return {
                ...result.rows[0],
                available_connectors: null,
                active_sessions: null,
                availability_summary_supported: false,
                heartbeat_supported: true,
                resolved_at: new Date().toISOString()
            };
        });
    }

    async list(
        request: any,
        query: Record<string, unknown>
    ) {

        const identity = this.staff(request);

        const page = this.integer(
            query.page,
            1,
            1000000
        );

        const limit = this.integer(
            query.limit,
            50,
            100
        );

        const search = this.search(query.search);

        const connection = this.connection(
            query.connection
        );

        const stationId = this.station(
            query.station_id
        );

        const args = [
            ...this.scopeArgs(identity),
            search,
            connection,
            stationId
        ];

        const filtered = `
            ${SCOPED_CHARGERS},
            filtered AS (
                SELECT *
                FROM scoped_chargers
                WHERE (
                    $3::text = ''
                    OR strpos(
                        lower(coalesce(charger_code, '')),
                        lower($3::text)
                    ) > 0
                    OR strpos(
                        lower(coalesce(charger_name, '')),
                        lower($3::text)
                    ) > 0
                    OR strpos(
                        lower(coalesce(station_code, '')),
                        lower($3::text)
                    ) > 0
                    OR strpos(
                        lower(coalesce(station_name, '')),
                        lower($3::text)
                    ) > 0
                )
                AND (
                    $4::text = 'all'
                    OR connection_state = $4::text
                )
                AND (
                    $5::uuid IS NULL
                    OR station_id = $5::uuid
                )
            )
        `;

        return this.db.transaction(async client => {

            await client.query(
                'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY'
            );

            const count = await client.query(
                `${filtered}
                SELECT count(*)::int AS total
                FROM filtered
                `,
                args
            );

            const result = await client.query(
                `${filtered}
                SELECT
                    f.*,
                    (
                        SELECT count(*)::int
                        FROM public.evses e
                        WHERE e.charger_id = f.id
                    ) AS evse_count,
                    (
                        SELECT count(*)::int
                        FROM public.connectors n
                        WHERE n.charger_id = f.id
                    ) AS connector_count
                FROM filtered f
                ORDER BY
                    f.station_code,
                    f.station_id,
                    f.charger_code,
                    f.id
                LIMIT $6::integer
                OFFSET $7::integer
                `,
                [
                    ...args,
                    limit,
                    (page - 1) * limit
                ]
            );

            const total = Number(
                count.rows[0]?.total ?? 0
            );

            const unique = new Set(
                result.rows.map(row => row.id)
            );

            const expected = Math.max(
                0,
                Math.min(
                    limit,
                    total - (page - 1) * limit
                )
            );

            if (
                unique.size !== result.rows.length ||
                result.rows.length !== expected
            ) {
                throw new ServiceUnavailableException(
                    'Monitoring data integrity unavailable'
                );
            }

            return {
                items: result.rows,
                page,
                limit,
                total,
                total_pages: Math.ceil(total / limit),
                heartbeat_supported: true,
                resolved_at: new Date().toISOString()
            };
        });
    }

    async detail(
        request: any,
        id: string
    ) {

        const identity = this.staff(request);

        const detail = await this.db.transaction(
            async client => {

                await client.query(
                    'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY'
                );

                const result = await client.query(
                    `${SCOPED_CHARGERS}
                    SELECT
                        f.*,
                        (
                            SELECT count(*)::int
                            FROM public.evses e
                            WHERE e.charger_id = f.id
                        ) AS evse_count,
                        (
                            SELECT count(*)::int
                            FROM public.connectors n
                            WHERE n.charger_id = f.id
                        ) AS connector_count
                    FROM scoped_chargers f
                    WHERE f.id = $3::uuid
                    `,
                    [
                        ...this.scopeArgs(identity),
                        id
                    ]
                );

                if (result.rows.length === 0) {
                    throw new NotFoundException(
                        'Charger not found'
                    );
                }

                if (result.rows.length !== 1) {
                    throw new ServiceUnavailableException(
                        'Monitoring data integrity unavailable'
                    );
                }

                return result.rows[0];
            }
        );

        await this.scope.assertAssigned(
            identity,
            'station',
            detail.station_id
        );

        return {
            ...detail,
            heartbeat_supported: true,
            availability_endpoint:
                `/chargers/${id}/availability`,
            resolved_at: new Date().toISOString()
        };
    }
}

@Controller('ocpp/monitoring')
@UseGuards(AuthenticationGuard, PermissionGuard)
export class OcppMonitoringController {

    constructor(
        private readonly service: OcppMonitoringService
    ) {}

    @Get('summary')
    @Header('Cache-Control', 'no-store')
    @RequirePermissions(
        'station.view',
        'charger.view',
        'evse.view',
        'connector.view',
        'tariff.view'
    )
    summary(@Req() request: any) {
        return this.service.summary(request);
    }

    @Get('chargers')
    @Header('Cache-Control', 'no-store')
    @RequirePermissions(
        'station.view',
        'charger.view',
        'evse.view',
        'connector.view',
        'tariff.view'
    )
    chargers(
        @Req() request: any,
        @Query() query: Record<string, unknown>
    ) {
        return this.service.list(request, query);
    }

    @Get('chargers/:id')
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
        @Param('id', ParseUUIDPipe) id: string
    ) {
        return this.service.detail(request, id);
    }
}