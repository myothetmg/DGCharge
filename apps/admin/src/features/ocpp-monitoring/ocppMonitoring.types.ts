export type ConnectionState =
    | 'online'
    | 'offline'
    | 'unknown';

export type ConnectionFilter =
    | 'all'
    | ConnectionState;

export interface MonitoringSummary {
    total_chargers: number;
    online: number;
    offline: number;
    unknown: number;
    stations_with_chargers: number;
    available_connectors: number | null;
    active_sessions: number | null;
    availability_summary_supported: boolean;
    heartbeat_supported: boolean;
    resolved_at: string;
}

export interface MonitoringCharger {
    id: string;
    station_id: string;
    station_code: string;
    station_name: string;
    charger_code: string;
    charger_name: string;
    ocpp_version: string | null;
    max_power_kw: number | string | null;
    manual_status: string;
    ocpp_identity: string | null;
    connection_status: string | null;
    registration_status: string | null;
    connection_state: ConnectionState;
    last_connected_at: string | null;
    last_disconnected_at: string | null;
    last_heartbeat_at: string | null;
    evse_count: number;
    connector_count: number;
}

export interface MonitoringPage {
    items: MonitoringCharger[];
    page: number;
    limit: number;
    total: number;
    total_pages: number;
    heartbeat_supported: boolean;
    resolved_at: string;
}

export interface MonitoringDetail
    extends MonitoringCharger {
    heartbeat_supported: boolean;
    availability_endpoint: string;
    resolved_at: string;
}

export interface AvailabilityConnector {
    connector_id: string;
    evse_id: string | null;
    effective_status: string;
    reported_status: string | null;
    is_available: boolean;
    has_active_session: boolean;
    has_reservation: boolean;
}

export interface AvailabilityPage {
    items: AvailabilityConnector[];
    page: number;
    limit: number;
    total: number;
    total_pages: number;
}