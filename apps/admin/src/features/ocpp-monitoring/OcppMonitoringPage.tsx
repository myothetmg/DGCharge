import * as M07React from "react";
import {
    useEffect,
    useState
} from 'react';

import { apiRequest } from '../../services/api';

import type {
    AvailabilityPage,
    ConnectionFilter,
    MonitoringDetail,
    MonitoringPage,
    MonitoringSummary
} from './ocppMonitoring.types';

import './ocpp-monitoring.css';

// DGCHARGE_OCPP_MONITORING_FRONTEND_V1_R02

interface Props {
    token: string;
    my?: boolean;
}

const PAGE_SIZE = 50;

export default function OcppMonitoringPage({
    token,
    my = false
}: Props) {

    const t = (en: string, mm: string) =>
        my ? mm : en;

    const [summary, setSummary] =
        useState<MonitoringSummary | null>(null);

    const [list, setList] =
        useState<MonitoringPage | null>(null);

    const [search, setSearch] = useState('');

    const [debouncedSearch, setDebouncedSearch] =
        useState('');

    const [connection, setConnection] =
        useState<ConnectionFilter>('all');

    const [page, setPage] = useState(1);
    const [revision, setRevision] = useState(0);

    const [summaryError, setSummaryError] =
        useState(false);

    const [listError, setListError] =
        useState(false);

    const [loading, setLoading] =
        useState(true);

    const [selected, setSelected] =
        useState<string | null>(null);

    const [detail, setDetail] =
        useState<MonitoringDetail | null>(null);

    const [detailError, setDetailError] =
        useState(false);

    const [availability, setAvailability] =
        useState<AvailabilityPage | null>(null);

    const [availabilityError, setAvailabilityError] =
        useState(false);

    const [connectorPage, setConnectorPage] =
        useState(1);

    // ==========================================
    // SEARCH DEBOUNCE
    // ==========================================

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setPage(1);
            setDebouncedSearch(search.trim());
        }, 300);

        return () => window.clearTimeout(timer);
    }, [search]);

    // ==========================================
    // MONITORING SUMMARY
    // ==========================================

    useEffect(() => {
        const controller = new AbortController();

        setSummary(null);
        setSummaryError(false);

        apiRequest<MonitoringSummary>(
            '/ocpp/monitoring/summary',
            {
                headers: {
                    Authorization: `Bearer ${token}`
                },
                signal: controller.signal
            }
        ).then(data => {
            if (!controller.signal.aborted) {
                setSummary(data);
            }
        }).catch(() => {
            if (!controller.signal.aborted) {
                setSummaryError(true);
            }
        });

        return () => controller.abort();

    }, [token, revision]);

    // ==========================================
    // CHARGER LIST
    // ==========================================

    useEffect(() => {
        const controller = new AbortController();

        setLoading(true);
        setList(null);
        setListError(false);

        const params = new URLSearchParams({
            page: String(page),
            limit: String(PAGE_SIZE),
            connection,
            search: debouncedSearch
        });

        apiRequest<MonitoringPage>(
            `/ocpp/monitoring/chargers?${params}`,
            {
                headers: {
                    Authorization: `Bearer ${token}`
                },
                signal: controller.signal
            }
        ).then(data => {
            if (!controller.signal.aborted) {
                setList(data);
            }
        }).catch(() => {
            if (!controller.signal.aborted) {
                setListError(true);
            }
        }).finally(() => {
            if (!controller.signal.aborted) {
                setLoading(false);
            }
        });

        return () => controller.abort();

    }, [
        token,
        page,
        connection,
        debouncedSearch,
        revision
    ]);

    // ==========================================
    // CHARGER DETAILS
    // ==========================================

    useEffect(() => {
        setDetail(null);
        setDetailError(false);

        if (!selected) return;

        const controller = new AbortController();

        apiRequest<MonitoringDetail>(
            `/ocpp/monitoring/chargers/${encodeURIComponent(selected)}`,
            {
                headers: {
                    Authorization: `Bearer ${token}`
                },
                signal: controller.signal
            }
        ).then(data => {
            if (!controller.signal.aborted) {
                setDetail(data);
            }
        }).catch(() => {
            if (!controller.signal.aborted) {
                setDetailError(true);
            }
        });

        return () => controller.abort();

    }, [token, selected, revision]);

    // ==========================================
    // CANONICAL CONNECTOR AVAILABILITY
    // ==========================================

    useEffect(() => {
        setAvailability(null);
        setAvailabilityError(false);

        if (!selected) return;

        const controller = new AbortController();

        const params = new URLSearchParams({
            page: String(connectorPage),
            limit: String(PAGE_SIZE)
        });

        apiRequest<AvailabilityPage>(
            `/chargers/${encodeURIComponent(selected)}/availability?${params}`,
            {
                headers: {
                    Authorization: `Bearer ${token}`
                },
                signal: controller.signal
            }
        ).then(data => {
            if (!controller.signal.aborted) {
                setAvailability(data);
            }
        }).catch(() => {
            if (!controller.signal.aborted) {
                setAvailabilityError(true);
            }
        });

        return () => controller.abort();

    }, [token, selected, connectorPage, revision]);

    // ==========================================
    // EVENT HANDLERS
    // ==========================================

    function selectConnection(
        value: ConnectionFilter
    ) {
        setPage(1);
        setConnection(value);
    }

    function selectCharger(id: string) {
        if (selected === id) {
            return;
        }

        setDetail(null);
        setDetailError(false);
        setAvailability(null);
        setAvailabilityError(false);
        setConnectorPage(1);
        setSelected(id);
    }

    function closeDetails() {
        setSelected(null);
        setDetail(null);
        setAvailability(null);
        setDetailError(false);
        setAvailabilityError(false);
    }

    function refresh() {
        setRevision(value => value + 1);
    }

    function date(value: string | null) {
        if (!value) return '—';

        const parsed = new Date(value);

        return Number.isNaN(parsed.getTime())
            ? '—'
            : parsed.toLocaleString(
                my ? 'my-MM' : 'en-GB'
            );
    }

    const stateLabel = (state: string) => {
        switch (state) {
            case 'online':
                return t(
                    'Online',
                    'ချိတ်ဆက်ထားသည်'
                );

            case 'offline':
                return t(
                    'Offline',
                    'ချိတ်ဆက်မှုမရှိ'
                );

            default:
                return t(
                    'Unknown',
                    'မသိရသေးပါ'
                );
        }
    };

    const cards: {
        key: ConnectionFilter;
        label: string;
        value: number | undefined;
    }[] = [
        {
            key: 'all',
            label: t(
                'Total Chargers',
                'Charger စုစုပေါင်း'
            ),
            value: summary?.total_chargers
        },
        {
            key: 'online',
            label: t(
                'Online',
                'ချိတ်ဆက်ထားသည်'
            ),
            value: summary?.online
        },
        {
            key: 'offline',
            label: t(
                'Offline',
                'ချိတ်ဆက်မှုမရှိ'
            ),
            value: summary?.offline
        },
        {
            key: 'unknown',
            label: t(
                'Unknown',
                'မသိရသေးပါ'
            ),
            value: summary?.unknown
        }
    ];

    const stations = Array.from(
        new Set(
            (list?.items ?? []).map(
                charger => charger.station_id
            )
        )
    );

    // ==========================================
    // PAGE RENDER
    // ==========================================

    return (
        <section className="dg-ocpp-monitor">

            <header className="dg-ocpp-heading">

                <div>
                    <h1>OCPP Monitoring</h1>

                    <p>
                        {t(
                            'Charger connectivity and operational status',
                            'Charger ချိတ်ဆက်မှုနှင့် လည်ပတ်မှုအခြေအနေ'
                        )}
                    </p>
                </div>

                <><M07AutomaticRefresh /><button id="dgcharge-m07-monitor-refresh"
                    type="button"
                    onClick={refresh}
                >
                    {t(
                        'Refresh',
                        'ပြန်လည်ရယူရန်'
                    )}
                </button></>

            </header>

            {summaryError && (
                <p role="alert">
                    {t(
                        'Monitoring summary unavailable.',
                        'Monitoring summary ရယူ၍မရပါ။'
                    )}
                </p>
            )}

            <div className="dg-ocpp-summary">

                {cards.map(card => (
                    <button
                        type="button"
                        key={card.key}
                        aria-pressed={
                            connection === card.key
                        }
                        className={
                            `dg-ocpp-card ${card.key}`
                        }
                        onClick={() =>
                            selectConnection(card.key)
                        }
                    >
                        <span>{card.label}</span>

                        <strong>
                            {card.value ?? '—'}
                        </strong>
                    </button>
                ))}

            </div>

            <p className="dg-ocpp-muted">
                {t(
                    'Online does not necessarily mean available for charging.',
                    'Online ဖြစ်ခြင်းသည် အားသွင်းနိုင်သည်ဟု မဆိုလိုပါ။'
                )}
            </p>

            <div className="dg-ocpp-toolbar">

                <input
                    type="search"
                    maxLength={150}
                    value={search}
                    aria-label={t(
                        'Search chargers or stations',
                        'Charger သို့မဟုတ် Station ရှာရန်'
                    )}
                    placeholder={t(
                        'Search station or charger...',
                        'Station သို့မဟုတ် Charger ရှာရန်...'
                    )}
                    onChange={event =>
                        setSearch(event.target.value)
                    }
                />

                <select
                    value={connection}
                    aria-label={t(
                        'Connection status',
                        'ချိတ်ဆက်မှုအခြေအနေ'
                    )}
                    onChange={event =>
                        selectConnection(
                            event.target.value as ConnectionFilter
                        )
                    }
                >
                    <option value="all">
                        {t(
                            'All statuses',
                            'အခြေအနေအားလုံး'
                        )}
                    </option>

                    <option value="online">
                        {stateLabel('online')}
                    </option>

                    <option value="offline">
                        {stateLabel('offline')}
                    </option>

                    <option value="unknown">
                        {stateLabel('unknown')}
                    </option>

                </select>

            </div>

            {loading && (
                <p role="status">
                    {t(
                        'Loading...',
                        'ရယူနေပါသည်...'
                    )}
                </p>
            )}

            {listError && (
                <p role="alert">
                    {t(
                        'Charger monitoring data unavailable.',
                        'Charger monitoring data ရယူ၍မရပါ။'
                    )}
                </p>
            )}

            {!loading &&
                !listError &&
                list?.items.length === 0 && (
                <p>
                    {t(
                        'No matching chargers.',
                        'ကိုက်ညီသော Charger မရှိပါ။'
                    )}
                </p>
            )}

            {stations.map(stationId => {

                const items = (list?.items ?? [])
                    .filter(
                        charger =>
                            charger.station_id === stationId
                    );

                return (
                    <section
                        key={stationId}
                        className="dg-ocpp-station"
                    >

                        <h2>
                            {items[0].station_name}

                            <small>
                                {items[0].station_code}
                            </small>
                        </h2>

                        {items.map(charger => (
                            <button
                                type="button"
                                className="dg-ocpp-row"
                                key={charger.id}
                                aria-expanded={
                                    selected === charger.id
                                }
                                onClick={() =>
                                    selectCharger(charger.id)
                                }
                            >

                                <div>
                                    <strong>
                                        {charger.charger_code}
                                    </strong>

                                    <span>
                                        {charger.charger_name}
                                    </span>
                                </div>

                                <div>
                                    <span>
                                        {charger.ocpp_version ?? '—'}
                                    </span>

                                    <span>
                                        {charger.max_power_kw === null
                                            ? '—'
                                            : `${charger.max_power_kw} kW`}
                                    </span>
                                </div>

                                <span
                                    className={
                                        `dg-ocpp-state ${charger.connection_state}`
                                    }
                                >
                                    {stateLabel(
                                        charger.connection_state
                                    )}
                                </span>

                            </button>
                        ))}

                    </section>
                );
            })}

            {list && (
                <div className="dg-ocpp-pagination">

                    <span>
                        {list.total} {
                            t('chargers', 'Charger')
                        }
                    </span>

                    <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() =>
                            setPage(value => value - 1)
                        }
                    >
                        {t('Previous', 'ယခင်')}
                    </button>

                    <span>
                        {page} / {
                            Math.max(1, list.total_pages)
                        }
                    </span>

                    <button
                        type="button"
                        disabled={
                            page >= list.total_pages
                        }
                        onClick={() =>
                            setPage(value => value + 1)
                        }
                    >
                        {t('Next', 'နောက်တစ်ခု')}
                    </button>

                </div>
            )}

            {selected && (
                <section
                    className="dg-ocpp-details"
                    aria-label={t(
                        'Charger monitoring details',
                        'Charger အသေးစိတ်အချက်အလက်'
                    )}
                >

                    <header className="dg-ocpp-heading">

                        <h2>
                            {t(
                                'Charger Details',
                                'Charger အသေးစိတ်'
                            )}
                        </h2>

                        <button
                            type="button"
                            onClick={closeDetails}
                        >
                            {t('Close', 'ပိတ်ရန်')}
                        </button>

                    </header>

                    {detailError && (
                        <p role="alert">
                            {t(
                                'Charger details unavailable.',
                                'Charger အသေးစိတ် ရယူ၍မရပါ။'
                            )}
                        </p>
                    )}

                    {!detail && !detailError && (
                        <p role="status">
                            {t(
                                'Loading...',
                                'ရယူနေပါသည်...'
                            )}
                        </p>
                    )}

                    {detail && (
                        <>
                            <h3>{detail.charger_code}</h3>

                            <dl className="dg-ocpp-fields">

                                {[
                                    [
                                        t('Station', 'Station'),
                                        detail.station_name
                                    ],
                                    [
                                        t('Charger', 'Charger'),
                                        detail.charger_name
                                    ],
                                    [
                                        'OCPP Identity',
                                        detail.ocpp_identity
                                    ],
                                    [
                                        'Protocol',
                                        detail.ocpp_version
                                    ],
                                    [
                                        t(
                                            'Connection',
                                            'ချိတ်ဆက်မှု'
                                        ),
                                        stateLabel(
                                            detail.connection_state
                                        )
                                    ],
                                    [
                                        'Registration',
                                        detail.registration_status
                                    ],
                                    [
                                        'Manual Status',
                                        detail.manual_status
                                    ],
                                    [
                                        'EVSE Count',
                                        detail.evse_count
                                    ],
                                    [
                                        'Connector Count',
                                        detail.connector_count
                                    ],
                                    [
                                        'Last Connected',
                                        date(
                                            detail.last_connected_at
                                        )
                                    ],
                                    [
                                        'Last Disconnected',
                                        date(
                                            detail.last_disconnected_at
                                        )
                                    ],
                                    [
                                        'Last Heartbeat',
                                        detail.heartbeat_supported
                                            ? date(
                                                detail.last_heartbeat_at
                                            )
                                            : t(
                                                'Unavailable',
                                                'မရရှိနိုင်သေးပါ'
                                            )
                                    ]
                                ].map(([label, value]) => (
                                    <div key={String(label)}>
                                        <dt>{label}</dt>
                                        <dd>{value ?? '—'}</dd>
                                    </div>
                                ))}

                            </dl>

                            <h3>
                                {t(
                                    'Connector Availability',
                                    'Connector အားသွင်းနိုင်မှု'
                                )}
                            </h3>

                            {availabilityError && (
                                <p role="alert">
                                    {t(
                                        'Availability data unavailable.',
                                        'Availability data ရယူ၍မရပါ။'
                                    )}
                                </p>
                            )}

                            {!availability &&
                                !availabilityError && (
                                <p role="status">
                                    {t(
                                        'Loading availability...',
                                        'Availability ရယူနေပါသည်...'
                                    )}
                                </p>
                            )}

                            {availability?.items.length === 0 && (
                                <p>
                                    {t(
                                        'No connectors on this page.',
                                        'ဤစာမျက်နှာတွင် Connector မရှိပါ။'
                                    )}
                                </p>
                            )}

                            {availability?.items.map(item => (
                                <div
                                    className="dg-ocpp-connector"
                                    key={item.connector_id}
                                >

                                    <div>

                                        <strong>
                                            {item.effective_status}
                                        </strong>

                                        <small>
                                            {item.connector_id}
                                        </small>

                                        {item.has_active_session && (
                                            <small>
                                                {t(
                                                    'Active session',
                                                    'အားသွင်းနေသော Session ရှိသည်'
                                                )}
                                            </small>
                                        )}

                                        {item.has_reservation && (
                                            <small>
                                                {t(
                                                    'Reserved',
                                                    'ကြိုတင်စာရင်းသွင်းထားသည်'
                                                )}
                                            </small>
                                        )}

                                    </div>

                                    <span
                                        className={
                                            item.is_available
                                                ? 'dg-ocpp-state online'
                                                : 'dg-ocpp-state unknown'
                                        }
                                    >
                                        {item.is_available
                                            ? t(
                                                'Available',
                                                'အားသွင်းနိုင်သည်'
                                            )
                                            : t(
                                                'Unavailable',
                                                'အားသွင်း၍မရပါ'
                                            )}
                                    </span>

                                </div>
                            ))}

                            {availability && (
                                <div className="dg-ocpp-pagination">

                                    <span>
                                        {availability.total} connectors
                                    </span>

                                    <button
                                        type="button"
                                        disabled={
                                            connectorPage <= 1
                                        }
                                        onClick={() =>
                                            setConnectorPage(
                                                value => value - 1
                                            )
                                        }
                                    >
                                        {t('Previous', 'ယခင်')}
                                    </button>

                                    <span>
                                        {connectorPage} / {
                                            Math.max(
                                                1,
                                                availability.total_pages
                                            )
                                        }
                                    </span>

                                    <button
                                        type="button"
                                        disabled={
                                            connectorPage >=
                                            availability.total_pages
                                        }
                                        onClick={() =>
                                            setConnectorPage(
                                                value => value + 1
                                            )
                                        }
                                    >
                                        {t('Next', 'နောက်တစ်ခု')}
                                    </button>

                                </div>
                            )}

                        </>
                    )}

                </section>
            )}

        </section>
    );
}
/* DGCHARGE_M07_AUTO_REFRESH */

function M07AutomaticRefresh() {
    M07React.useEffect(() => {
        const timer = window.setInterval(() => {
            if (document.visibilityState !== "visible") {
                return;
            }

            const button = document.getElementById(
                "dgcharge-m07-monitor-refresh"
            );

            if (
                button instanceof HTMLButtonElement &&
                !button.disabled
            ) {
                button.click();
            }
        }, 15000);

        return () => window.clearInterval(timer);
    }, []);

    return null;
}
