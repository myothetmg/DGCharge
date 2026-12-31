import {
    Injectable,
    Logger,
    BeforeApplicationShutdown
} from '@nestjs/common';

import {
    IncomingMessage,
    Server
} from 'node:http';

import { Duplex } from 'node:stream';

import { randomUUID } from 'node:crypto';

import {
    WebSocket,
    WebSocketServer,
    RawData
} from 'ws';

import { OCPP_CONFIG } from './ocpp.config';

import {
    isOcppProtocol,
    OcppProtocol
} from './ocpp.types';

import {
    OcppAuth,
    AuthenticatedCharger
} from './ocpp.auth';

import {
    OcppReplayCache,
    createReplayFingerprint
} from './ocpp.replay';

// DGCHARGE_OCPP_REPLAY_CACHE_V1

interface ChargerConnection {

    connectionId: string;

    charger: AuthenticatedCharger;

    socket: WebSocket;

    connectedAt: number;

    lastPongAt: number;

    alive: boolean;

    disconnectReason: OcppDisconnectReason;

    ocpp16: Ocpp16State;

    ocpp201: Ocpp201State;

    messageWindowAt: number;

    messageCount: number;

    messageQueue: Promise<void>;

    replay: OcppReplayCache;

    queuedMessages: number;

    messageFailed: boolean;

    connectedMonotonicAt: number;

    lastProtocolActivityAt: number | null;

    bootDeadlineTimer?: NodeJS.Timeout;
}

interface PendingConnection {

    socket: Duplex;

    timer: NodeJS.Timeout;

    cancelled: boolean;
}

import {
    decodeOcppMessage,
    encodeOcppMessage
} from './ocpp.codec';

import {
    OcppMessageType
} from './ocpp.types';

import {
    Ocpp16State,
    createOcpp16State,
    handleOcpp16Call
} from './ocpp16.handler';

import {
    Ocpp201State,
    createOcpp201State,
    handleOcpp201Call
} from './ocpp201.handler';

// DGCHARGE_OCPP201_HANDLER_V1

import {
    OcppLifecycle,
    OcppDisconnectReason
} from './ocpp.lifecycle';

// DGCHARGE_OCPP_CONNECTION_PERSISTENCE_V1

// DGCHARGE_OCPP_AUTH_UPGRADE_V1

@Injectable()
export class OcppGateway
implements BeforeApplicationShutdown {

    private readonly logger =
        new Logger(OcppGateway.name);

    private server: Server | null = null;

    private wss: WebSocketServer | null = null;

    private stopping = false;

    // DGCHARGE_OCPP_GRACEFUL_SHUTDOWN_V1

    private shutdownPromise?: Promise<void>;

    private readonly maxDevelopmentConnections =
        Math.min(32, OCPP_CONFIG.maxConnections);

    private readonly shutdownDrainMs = 10000;

    private readonly shutdownSocketMs = 3000;

    private readonly shutdownCleanupMs = 15000;

    private readonly shutdownBudgetMs = 30000;

    private async waitWithin(
        task: Promise<unknown>,
        timeoutMs: number
    ): Promise<boolean> {

        if (timeoutMs <= 0) {
            return false;
        }

        let timer: NodeJS.Timeout | undefined;

        try {

            return await Promise.race([

                task.then(
                    () => true,
                    () => false
                ),

                new Promise<boolean>(resolve => {

                    timer = setTimeout(
                        () => resolve(false),
                        timeoutMs
                    );

                })

            ]);

        } finally {

            if (timer) {
                clearTimeout(timer);
            }
        }
    }

    private async drainLifecycleTasks(
        deadline: number
    ): Promise<boolean> {

        while (this.lifecycleTasks.size > 0) {

            const remaining =
                deadline - performance.now();

            if (remaining <= 0) {
                return false;
            }

            const drained = await this.waitWithin(
                Promise.allSettled(
                    Array.from(this.lifecycleTasks)
                ),
                remaining
            );

            if (!drained) {
                return false;
            }
        }

        return true;
    }

    private pingTimer?: NodeJS.Timeout;

    private readonly connections =
        new Map<string, ChargerConnection>();

    private readonly pending =
        new Map<string, PendingConnection>();

    private readonly maxPending = 2;

    private readonly lifecycleTasks =
        new Set<Promise<void>>();

    private monitoring = false;

    // DGCHARGE_OCPP_LIFECYCLE_HARDENING_V1

    private readonly bootTimeoutMs = 30000;

    private readonly heartbeatTimeoutMs = 150000;

    private readonly maxGlobalQueuedMessages = 64;

    private globalQueuedMessages = 0;

    private recoveryRunning = false;

    constructor(
        private readonly auth: OcppAuth,
        private readonly lifecycle: OcppLifecycle
    ) {}

    private track(task: Promise<void>): void {

        const guarded = task.catch(() => {

            this.logger.warn(
                'OCPP lifecycle operation failed'
            );

        });

        this.lifecycleTasks.add(guarded);

        void guarded.then(() => {

            this.lifecycleTasks.delete(guarded);

        });
    }

    private async closePersisted(
        id: string,
        reason: OcppDisconnectReason
    ): Promise<void> {

        try {

            await this.lifecycle.close(id, reason);

        } catch {

            this.logger.warn(
                'OCPP connection cleanup deferred'
            );

        }
    }

    attach(server: Server): void {

        if (this.server || this.wss) {

            throw new Error(
                'OCPP gateway already attached'
            );

        }

        if (this.stopping) {

            throw new Error(
                'OCPP gateway is stopping'
            );

        }

        this.wss = new WebSocketServer({

            noServer: true,

            clientTracking: true,

            maxPayload:
                OCPP_CONFIG.maxPayloadBytes,

            perMessageDeflate: false,

            handleProtocols: protocols => {

                if (protocols.size !== 1) {
                    return false;
                }

                const protocol =
                    protocols.values().next().value;

                return typeof protocol === 'string' &&
                    isOcppProtocol(protocol)
                    ? protocol
                    : false;
            }
        });

        this.wss.on('error', () => {

            this.logger.error(
                'OCPP WebSocket server error'
            );

        });

        this.server = server;

        server.on(
            'upgrade',
            this.handleUpgrade
        );

        this.pingTimer = setInterval(
            () => {
                if (
                    !this.stopping &&
                    !this.monitoring
                ) {

                    this.track(
                        this.checkConnections()
                    );

                }
            },
            OCPP_CONFIG.pingIntervalMs
        );

        this.pingTimer.unref();

        this.track(
            this.recoverStaleConnections()
        );

        this.logger.log(
            'OCPP authenticated transport attached'
        );

        this.logger.log(
            process.env.OCPP_GATEWAY_ENABLED === 'true'
                ? 'OCPP gateway enabled in development mode'
                : 'OCPP gateway disabled'
        );
    }

    private readonly handleUpgrade = (
        request: IncomingMessage,
        socket: Duplex,
        head: Buffer
    ): void => {

        socket.on('error', () => {
            socket.destroy();
        });

        this.track(
            this.upgrade(
                request,
                socket,
                head
            ).catch(() => {

                socket.destroy();

            })
        );
    };

    private async upgrade(
        request: IncomingMessage,
        socket: Duplex,
        head: Buffer
    ): Promise<void> {

        const rawUrl = request.url ?? '';

        if (!rawUrl.startsWith(
            OCPP_CONFIG.endpointPrefix
        )) {

            this.reject(
                socket,
                404,
                'Not Found'
            );

            return;
        }

        if (
            this.stopping ||
            !this.wss ||
            process.env.OCPP_GATEWAY_ENABLED
                !== 'true' ||
            process.env.OCPP_SIMULATOR_ENABLED
                !== 'true'
        ) {

            this.reject(
                socket,
                503,
                'Service Unavailable'
            );

            return;
        }

        // Development-only direct loopback access.
        // Do not trust forwarded proxy headers.

        const address =
            request.socket.remoteAddress ?? '';

        if (
            ![
                '127.0.0.1',
                '::1',
                '::ffff:127.0.0.1'
            ].includes(address) ||
            request.headers.forwarded !== undefined ||
            request.headers['x-forwarded-for'] !== undefined ||
            request.headers['x-forwarded-proto'] !== undefined
        ) {

            this.reject(
                socket,
                403,
                'Forbidden'
            );

            return;
        }

        if (
            request.method !== 'GET' ||
            rawUrl.length >
                OCPP_CONFIG.maxRequestUrlLength ||
            rawUrl.includes('?') ||
            rawUrl.includes('#')
        ) {

            this.reject(
                socket,
                400,
                'Bad Request'
            );

            return;
        }

        let identity: string;

        try {

            identity = decodeURIComponent(
                rawUrl.slice(
                    OCPP_CONFIG.endpointPrefix.length
                )
            );

        } catch {

            this.reject(
                socket,
                400,
                'Bad Request'
            );

            return;
        }

        if (
            identity.length < 1 ||
            identity.length >
                OCPP_CONFIG.maxIdentityLength ||
            !/^[A-Za-z0-9._~-]+$/.test(identity) ||
            identity === '.' ||
            identity === '..'
        ) {

            this.reject(
                socket,
                400,
                'Bad Request'
            );

            return;
        }

        const protocol =
            this.readProtocol(request);

        const key =
            request.headers['sec-websocket-key'];

        const connectionHeader =
            request.headers.connection ?? '';

        if (
            !protocol ||
            request.headers.upgrade?.toLowerCase()
                !== 'websocket' ||
            request.headers['sec-websocket-version']
                !== '13' ||
            !connectionHeader
                .toLowerCase()
                .split(',')
                .map(value => value.trim())
                .includes('upgrade') ||
            typeof key !== 'string' ||
            !/^[A-Za-z0-9+/]{22}==$/.test(key) ||
            head.length >
                OCPP_CONFIG.maxPayloadBytes
        ) {

            this.reject(
                socket,
                400,
                'Bad Request'
            );

            return;
        }

        if (
            this.connections.size +
                this.pending.size >= this.maxDevelopmentConnections ||
            this.pending.size >= this.maxPending
        ) {

            this.reject(
                socket,
                429,
                'Too Many Requests'
            );

            return;
        }

        if (this.pending.has(identity)) {

            this.reject(
                socket,
                429,
                'Too Many Requests'
            );

            return;
        }

        socket.pause();

        const pending: PendingConnection = {

            socket,

            cancelled: false,

            timer: setTimeout(() => {

                pending.cancelled = true;

                socket.destroy();

            }, OCPP_CONFIG.handshakeTimeoutMs)
        };

        pending.timer.unref();

        this.pending.set(
            identity,
            pending
        );

        const cancel = (): void => {

            pending.cancelled = true;

        };

        socket.once('close', cancel);

        try {

            const result =
                await this.auth.authenticate(
                    request,
                    identity,
                    protocol
                );

            if (
                pending.cancelled ||
                socket.destroyed ||
                this.stopping ||
                !this.wss
            ) {

                socket.destroy();

                return;
            }

            if (result.ok === false) {

                const reason = {

                    401: 'Unauthorized',

                    429: 'Too Many Requests',

                    503: 'Service Unavailable'

                }[result.status];

                this.reject(
                    socket,
                    result.status,
                    reason
                );

                return;
            }

            const charger = result.charger;

            // Physical access remains disabled until
            // production TLS and connection lifecycle
            // authorization are implemented.

            if (
                charger.deviceType !== 'simulator'
            ) {

                this.reject(
                    socket,
                    403,
                    'Forbidden'
                );

                return;
            }

            if (
                this.connections.has(
                    charger.ocppChargerId
                )
            ) {

                this.reject(
                    socket,
                    409,
                    'Conflict'
                );

                return;
            }

            if (
                this.connections.size >= this.maxDevelopmentConnections
            ) {

                this.reject(
                    socket,
                    429,
                    'Too Many Requests'
                );

                return;
            }

            // Authentication completed.
            // Persist the connection before upgrade.

            const connectionId = randomUUID();

            let registered = false;

            try {

                await this.lifecycle.open(
                    charger,
                    connectionId,
                    address
                );

                if (
                    pending.cancelled ||
                    socket.destroyed ||
                    this.stopping ||
                    !this.wss
                ) {

                    socket.destroy();

                    return;
                }

                this.wss.handleUpgrade(
                    request,
                    socket,
                    head,
                    ws => {

                        registered =
                            this.registerConnection(
                                ws,
                                charger,
                                connectionId
                            );

                        if (registered) {

                            socket.resume();

                        }
                    }
                );

            } catch (error) {

                const code = (
                    error as { code?: string }
                )?.code;

                if (!registered) {

                    if (code === '23505') {

                        this.reject(
                            socket,
                            409,
                            'Conflict'
                        );

                    } else {

                        this.reject(
                            socket,
                            503,
                            'Service Unavailable'
                        );

                    }

                } else {

                    socket.destroy();

                }

            } finally {

                if (!registered) {

                    await this.closePersisted(
                        connectionId,
                        'upgrade_failed'
                    );

                }
            }

        } finally {

            clearTimeout(pending.timer);

            socket.removeListener(
                'close',
                cancel
            );

            if (
                this.pending.get(identity) ===
                    pending
            ) {

                this.pending.delete(identity);

            }
        }
    }

    private registerConnection(
        socket: WebSocket,
        charger: AuthenticatedCharger,
        connectionId: string
    ): boolean {

        if (
            this.stopping ||
            this.connections.has(
                charger.ocppChargerId
            )
        ) {

            socket.terminate(); return false;
        }

        const now = Date.now();

        const connection: ChargerConnection = {

            connectionId,

            charger,

            socket,

            connectedAt: now,

            lastPongAt: now,

            alive: true,

            disconnectReason: 'socket_closed',

            ocpp16: createOcpp16State(),

            ocpp201: createOcpp201State(),

            messageWindowAt: now,

            messageCount: 0,

            messageQueue: Promise.resolve(),

            queuedMessages: 0,

            messageFailed: false,

            replay: new OcppReplayCache(),

            connectedMonotonicAt: performance.now(),

            lastProtocolActivityAt: null
        };

        this.connections.set(
            charger.ocppChargerId,
            connection
        );

        connection.bootDeadlineTimer = setTimeout(() => {

            if (
                connection.lastProtocolActivityAt === null &&
                this.connections.get(
                    charger.ocppChargerId
                ) === connection
            ) {

                connection.messageFailed = true;

                connection.disconnectReason =
                    'protocol_error';

                socket.terminate();

            }

        }, this.bootTimeoutMs);

        connection.bootDeadlineTimer.unref();

        socket.on('pong', () => {

            connection.alive = true;

            connection.lastPongAt = Date.now();

        });

        socket.on(
            'message',
            (data: RawData, binary: boolean) => {

                this.enqueueMessage(
                    connection,
                    data,
                    binary
                );

            }
        );

        socket.on('error', () => {

            if (!this.stopping) {

                connection.disconnectReason =
                    'socket_error';

            }

            socket.terminate();

        });

        socket.once('close', () => {

            connection.replay.clear();

            connection.messageFailed = true;

            if (connection.bootDeadlineTimer) {

                clearTimeout(
                    connection.bootDeadlineTimer
                );

                connection.bootDeadlineTimer =
                    undefined;
            }

            const current =
                this.connections.get(
                    charger.ocppChargerId
                );

            if (current === connection) {

                this.connections.delete(
                    charger.ocppChargerId
                );

            }

            if (!this.stopping) {

                this.track(
                    this.closePersisted(
                        connection.connectionId,
                        connection.disconnectReason
                    )
                );

            }

            this.logger.log(
                'OCPP connection closed'
            );

        });

        this.logger.log(
            'Authenticated OCPP simulator connected'
        );

        return true;
    }

    // DGCHARGE_OCPP16_HANDLER_V1

    
    // DGCHARGE_OCPP_BOOT_HEARTBEAT_PERSISTENCE_V1

    private enqueueMessage(
        connection: ChargerConnection,
        data: RawData,
        binary: boolean
    ): void {

        const socket = connection.socket;

        if (
            this.stopping ||
            connection.messageFailed ||
            socket.readyState !== WebSocket.OPEN
        ) {
            return;
        }

        if (
            process.env.OCPP_GATEWAY_ENABLED !== 'true' ||
            process.env.OCPP_SIMULATOR_ENABLED !== 'true'
        ) {

            connection.messageFailed = true;

            connection.disconnectReason =
                'gateway_shutdown';

            socket.terminate();

            return;
        }

        if (
            connection.queuedMessages >= 8 ||
            this.globalQueuedMessages >=
                this.maxGlobalQueuedMessages
        ) {

            connection.messageFailed = true;

            connection.disconnectReason =
                'protocol_error';

            socket.terminate();

            return;
        }

        connection.queuedMessages++;

        this.globalQueuedMessages++;

        const task = connection.messageQueue
            .then(async () => {

                if (
                    this.stopping ||
                    connection.messageFailed ||
                    socket.readyState !== WebSocket.OPEN ||
                    this.connections.get(
                        connection.charger.ocppChargerId
                    ) !== connection
                ) {
                    return;
                }

                if (this.protocolDeadlineExceeded(connection)) {

                    connection.messageFailed = true;

                    connection.disconnectReason =
                        'heartbeat_timeout';

                    socket.terminate();

                    return;
                }

                await this.handleMessage(
                    connection,
                    data,
                    binary
                );

            })
            .catch(() => {

                connection.messageFailed = true;

                connection.disconnectReason =
                    'protocol_error';

                socket.terminate();

            })
            .finally(() => {

                connection.queuedMessages--;

                this.globalQueuedMessages--;

            });

        connection.messageQueue = task;

        this.track(task);
    }

    private async handleMessage(
        connection: ChargerConnection,
        data: RawData,
        binary: boolean
    ): Promise<void> {

        const socket = connection.socket;

        if (socket.readyState !== WebSocket.OPEN) {
            return;
        }

        if (binary) {

            socket.close(
                1003,
                'Text messages required'
            );

            return;
        }

        if (
            connection.charger.protocol !== 'ocpp1.6' &&
            connection.charger.protocol !== 'ocpp2.0.1'
        ) {

            socket.close(
                1008,
                'Unsupported protocol'
            );

            return;
        }

        // Bound inbound message rate.

        const now = Date.now();

        if (
            now - connection.messageWindowAt
                >= 60000
        ) {

            connection.messageWindowAt = now;

            connection.messageCount = 0;

        }

        connection.messageCount++;

        if (connection.messageCount > 120) {

            socket.close(
                1008,
                'Message rate exceeded'
            );

            return;
        }

        if (socket.bufferedAmount > 262144) {

            socket.terminate();

            return;
        }

        try {

            const decoded =
                decodeOcppMessage(data);

            if (!decoded.ok) {

                // Malformed envelopes cannot be
                // safely correlated with a CALL.

                socket.close(
                    1008,
                    'Invalid OCPP message'
                );

                return;
            }

            const message = decoded.message;

            if (
                message[0] !==
                    OcppMessageType.CALL
            ) {

                // No outbound CALLs exist yet.
                // Reject unsolicited responses.

                socket.close(
                    1008,
                    'Unexpected OCPP response'
                );

                return;
            }

            const [
                ,
                messageId,
                action,
                payload
            ] = message;

            if (
                !(await this.authorizeConnection(
                    connection
                ))
            ) {
                return;
            }

            const fingerprint =
                createReplayFingerprint(
                    connection.charger.protocol,
                    action,
                    payload
                );

            const replay =
                connection.replay.lookup(
                    messageId,
                    fingerprint
                );

            if (
                replay.status === 'conflict' ||
                replay.status === 'capacity'
            ) {

                connection.messageFailed = true;

                connection.disconnectReason =
                    'protocol_error';

                socket.terminate();

                return;
            }

            if (replay.status === 'match') {

                if (
                    this.stopping ||
                    connection.messageFailed ||
                    socket.readyState !== WebSocket.OPEN ||
                    process.env.OCPP_GATEWAY_ENABLED !== 'true' ||
                    process.env.OCPP_SIMULATOR_ENABLED !== 'true' ||
                    this.connections.get(
                        connection.charger.ocppChargerId
                    ) !== connection
                ) {

                    connection.messageFailed = true;

                    socket.terminate();

                    return;
                }

                socket.send(
                    replay.response,
                    { binary: false },
                    error => {

                        if (error) {

                            connection.messageFailed = true;

                            socket.terminate();
                        }
                    }
                );

                return;
            }

            // Work on temporary protocol state.
            // Do not commit in-memory state until
            // database persistence succeeds.

            const state16 = {
                ...connection.ocpp16
            };

            const state201 = {
                ...connection.ocpp201
            };

            const is16 =
                connection.charger.protocol === 'ocpp1.6';

            let response = is16
                ? handleOcpp16Call(
                    connection.charger,
                    state16,
                    messageId,
                    action,
                    payload
                )
                : handleOcpp201Call(
                    connection.charger,
                    state201,
                    messageId,
                    action,
                    payload
                );

            if (
                response[0] ===
                    OcppMessageType.CALLRESULT &&
                (
                    action === 'BootNotification' ||
                    action === 'Heartbeat'
                )
            ) {

                let persistedAt: Date;

                try {

                    if (
                        this.stopping ||
                        connection.messageFailed ||
                        process.env.OCPP_GATEWAY_ENABLED !== 'true' ||
                        process.env.OCPP_SIMULATOR_ENABLED !== 'true' ||
                        socket.readyState !== WebSocket.OPEN
                    ) {
                        throw new Error(
                            'Connection unavailable'
                        );
                    }

                    if (action === 'BootNotification') {

                        const state = is16
                            ? state16
                            : state201;

                        if (
                            state.registrationStatus !==
                                'accepted' ||
                            typeof state.vendor !== 'string' ||
                            typeof state.model !== 'string'
                        ) {
                            throw new Error(
                                'Invalid registration state'
                            );
                        }

                        const serialValue = is16
                            ? (
                                payload.chargePointSerialNumber ??
                                payload.chargeBoxSerialNumber
                            )
                            : state201.serialNumber;

                        persistedAt =
                            await this.lifecycle.persistBoot(
                                connection.charger,
                                connection.connectionId,
                                messageId,
                                {
                                    vendor: state.vendor,
                                    model: state.model,
                                    firmware:
                                        state.firmwareVersion,
                                    serial:
                                        typeof serialValue === 'string'
                                            ? serialValue
                                            : null
                                }
                            );

                        state.bootedAt =
                            persistedAt.getTime();

                        state.lastHeartbeatAt = null;

                    } else {

                        persistedAt =
                            await this.lifecycle.persistHeartbeat(
                                connection.charger,
                                connection.connectionId,
                                messageId
                            );

                        if (is16) {

                            state16.lastHeartbeatAt =
                                persistedAt.getTime();

                        } else {

                            state201.lastHeartbeatAt =
                                persistedAt.getTime();

                        }
                    }

                    if (
                        this.stopping ||
                        connection.messageFailed ||
                        process.env.OCPP_GATEWAY_ENABLED !== 'true' ||
                        process.env.OCPP_SIMULATOR_ENABLED !== 'true' ||
                        socket.readyState !== WebSocket.OPEN ||
                        this.connections.get(
                            connection.charger.ocppChargerId
                        ) !== connection
                    ) {

                        connection.messageFailed = true;

                        socket.terminate();

                        return;
                    }

                    connection.lastProtocolActivityAt =
                        performance.now();

                    if (
                        action === 'BootNotification' &&
                        connection.bootDeadlineTimer
                    ) {

                        clearTimeout(
                            connection.bootDeadlineTimer
                        );

                        connection.bootDeadlineTimer =
                            undefined;

                    }

                    response[2].currentTime =
                        persistedAt.toISOString();

                    if (is16) {

                        connection.ocpp16 = state16;

                    } else {

                        connection.ocpp201 = state201;

                    }

                } catch {

                    connection.messageFailed = true;

                    connection.disconnectReason =
                        'protocol_error';

                    this.logger.warn(
                        'OCPP persistence operation failed'
                    );

                    socket.terminate();

                    return;
                }
            }


            // DGCHARGE_OCPP16_STATUS_GATEWAY_V1

            if (
                is16 &&
                action === 'StatusNotification' &&
                response[0] === OcppMessageType.CALLRESULT
            ) {

                try {

                    if (
                        this.stopping ||
                        connection.messageFailed ||
                        process.env.OCPP_GATEWAY_ENABLED !== 'true' ||
                        process.env.OCPP_SIMULATOR_ENABLED !== 'true' ||
                        socket.readyState !== WebSocket.OPEN ||
                        this.connections.get(
                            connection.charger.ocppChargerId
                        ) !== connection
                    ) {

                        throw new Error(
                            'Connection unavailable'
                        );
                    }

                    await this.lifecycle.persistStatus(
                        connection.charger,
                        connection.connectionId,
                        messageId,
                        {
                            evseNumber: null,

                            connectorNumber:
                                payload.connectorId as number,

                            status:
                                payload.status as string,

                            errorCode:
                                payload.errorCode as string,

                            info:
                                typeof payload.info === 'string'
                                    ? payload.info
                                    : null,

                            reportedAt:
                                typeof payload.timestamp === 'string'
                                    ? payload.timestamp
                                    : null
                        }
                    );

                    // StatusNotification does not
                    // extend the Heartbeat deadline.
                    // Existing response guards and
                    // replay cache run after COMMIT.

                } catch {

                    connection.messageFailed = true;

                    connection.disconnectReason =
                        'protocol_error';

                    this.logger.warn(
                        'OCPP status persistence failed'
                    );

                    socket.terminate();

                    return;
                }
            }

            // DGCHARGE_OCPP201_STATUS_GATEWAY_V1

            if (
                !is16 &&
                connection.charger.protocol === 'ocpp2.0.1' &&
                action === 'StatusNotification' &&
                response[0] === OcppMessageType.CALLRESULT
            ) {

                try {

                    if (
                        this.stopping ||
                        connection.messageFailed ||
                        process.env.OCPP_GATEWAY_ENABLED !== 'true' ||
                        process.env.OCPP_SIMULATOR_ENABLED !== 'true' ||
                        socket.readyState !== WebSocket.OPEN ||
                        this.connections.get(
                            connection.charger.ocppChargerId
                        ) !== connection
                    ) {

                        throw new Error(
                            'Connection unavailable'
                        );
                    }

                    await this.lifecycle.persistStatus(
                        connection.charger,
                        connection.connectionId,
                        messageId,
                        {
                            evseNumber:
                                payload.evseId as number,

                            connectorNumber:
                                payload.connectorId as number,

                            status:
                                payload.connectorStatus as string,

                            errorCode: null,

                            info: null,

                            reportedAt:
                                payload.timestamp as string
                        }
                    );

                    // StatusNotification is not Heartbeat.
                    // Preserve the existing protocol deadline.
                    // Response encoding and replay caching
                    // occur only after database COMMIT.

                } catch {

                    connection.messageFailed = true;

                    connection.disconnectReason =
                        'protocol_error';

                    this.logger.warn(
                        'OCPP status persistence failed'
                    );

                    socket.terminate();

                    return;
                }
            }

            const encoded =
                encodeOcppMessage(response);

            if (
                this.stopping ||
                connection.messageFailed ||
                socket.readyState !== WebSocket.OPEN ||
                process.env.OCPP_GATEWAY_ENABLED !== 'true' ||
                process.env.OCPP_SIMULATOR_ENABLED !== 'true' ||
                this.connections.get(
                    connection.charger.ocppChargerId
                ) !== connection
            ) {

                connection.messageFailed = true;

                socket.terminate();

                return;
            }

            connection.replay.remember(
                messageId,
                fingerprint,
                encoded
            );

            socket.send(

                encoded,

                { binary: false },

                error => {

                    if (error) {

                        socket.terminate();

                    }
                }
            );

        } catch {

            socket.terminate();

        }
    }

    
    
    private async recoverStaleConnections(): Promise<void> {

        if (
            this.stopping ||
            this.recoveryRunning
        ) {
            return;
        }

        this.recoveryRunning = true;

        try {

            await this.lifecycle.recover();

        } catch {

            this.logger.warn(
                'OCPP stale connection recovery deferred'
            );

        } finally {

            this.recoveryRunning = false;

        }
    }

    
    // DGCHARGE_OCPP_CONNECTION_AUTHORIZATION_V1

    private async authorizeConnection(
        connection: ChargerConnection
    ): Promise<boolean> {

        const socket = connection.socket;

        const isCurrent = (): boolean => {

            return (
                !this.stopping &&
                !connection.messageFailed &&
                process.env.OCPP_GATEWAY_ENABLED === 'true' &&
                process.env.OCPP_SIMULATOR_ENABLED === 'true' &&
                connection.charger.deviceType === 'simulator' &&
                socket.readyState === WebSocket.OPEN &&
                this.connections.get(
                    connection.charger.ocppChargerId
                ) === connection
            );
        };

        if (!isCurrent()) {

            connection.messageFailed = true;

            connection.disconnectReason =
                this.stopping
                    ? 'gateway_shutdown'
                    : 'protocol_error';

            socket.terminate();

            return false;
        }

        try {

            const authorized =
                await this.lifecycle.authorize(
                    connection.charger,
                    connection.connectionId
                );

            if (!authorized) {

                connection.messageFailed = true;

                connection.disconnectReason =
                    'credential_revoked';

                socket.terminate();

                return false;
            }

            if (!isCurrent()) {

                connection.messageFailed = true;

                connection.disconnectReason =
                    this.stopping
                        ? 'gateway_shutdown'
                        : 'protocol_error';

                socket.terminate();

                return false;
            }

            if (
                this.protocolDeadlineExceeded(
                    connection
                )
            ) {

                connection.messageFailed = true;

                connection.disconnectReason =
                    'heartbeat_timeout';

                socket.terminate();

                return false;
            }

            return true;

        } catch {

            connection.messageFailed = true;

            connection.disconnectReason =
                'protocol_error';

            this.logger.warn(
                'OCPP connection authorization unavailable'
            );

            socket.terminate();

            return false;
        }
    }

    private protocolDeadlineExceeded(
        connection: ChargerConnection
    ): boolean {

        const now = performance.now();

        if (
            connection.lastProtocolActivityAt === null
        ) {

            return now -
                connection.connectedMonotonicAt >=
                    this.bootTimeoutMs;
        }

        return now -
            connection.lastProtocolActivityAt >=
                this.heartbeatTimeoutMs;
    }

    private async checkConnections(): Promise<void> {

        if (this.stopping || this.monitoring) {
            return;
        }

        this.monitoring = true;

        try {

            const enabled =
                process.env.OCPP_GATEWAY_ENABLED === 'true' &&
                process.env.OCPP_SIMULATOR_ENABLED === 'true';

            if (!enabled) {

                for (
                    const connection
                    of this.connections.values()
                ) {

                    connection.disconnectReason =
                        'gateway_shutdown';

                    connection.socket.terminate();

                }

                await this.recoverStaleConnections();

                return;
            }

            const snapshot =
                Array.from(this.connections.values());

            const workers =
                Math.min(2, snapshot.length);

            let index = 0;

            await Promise.all(
                Array.from(
                    { length: workers },
                    async () => {

                        while (
                            !this.stopping &&
                            index < snapshot.length
                        ) {

                            const connection =
                                snapshot[index++];

                            const socket =
                                connection.socket;

                            if (
                                this.connections.get(
                                    connection.charger.ocppChargerId
                                ) !== connection
                            ) {
                                continue;
                            }

                            if (
                                !connection.alive ||
                                this.protocolDeadlineExceeded(
                                    connection
                                ) ||
                                socket.readyState !==
                                    WebSocket.OPEN
                            ) {

                                connection.disconnectReason =
                                    'heartbeat_timeout';

                                socket.terminate();

                                continue;
                            }

                            try {

                                if (!(await this.authorizeConnection(connection))) {
                                    continue;
                                }
                                                                const valid =
                                    await this.lifecycle.touch(
                                        connection.connectionId
                                    );

                                if (
                                    !valid ||
                                    this.stopping ||
                                    socket.readyState !==
                                        WebSocket.OPEN
                                ) {

                                    connection.disconnectReason =
                                        this.stopping
                                            ? 'gateway_shutdown'
                                            : 'protocol_error';

                                    socket.terminate();

                                    continue;
                                }

                                connection.alive = false;

                                socket.ping();

                            } catch {

                                connection.disconnectReason =
                                    'socket_error';

                                socket.terminate();

                            }
                        }
                    }
                )
            );

            if (!this.stopping) {

                await this.recoverStaleConnections();

            }

        } finally {

            this.monitoring = false;

        }
    }

    private readProtocol(
        request: IncomingMessage
    ): OcppProtocol | null {

        const header =
            request.headers[
                'sec-websocket-protocol'
            ];

        if (typeof header !== 'string') {
            return null;
        }

        const protocols = header
            .split(',')
            .map(value => value.trim());

        if (protocols.length !== 1) {
            return null;
        }

        return isOcppProtocol(protocols[0])
            ? protocols[0]
            : null;
    }

    private reject(
        socket: Duplex,
        status: number,
        reason: string
    ): void {

        if (socket.destroyed) {
            return;
        }

        const authenticateHeader =
            status === 401
                ? 'WWW-Authenticate: Basic realm="DGCharge OCPP"\r\n'
                : '';

        const retryHeader =
            status === 429
                ? 'Retry-After: 60\r\n'
                : '';

        try {

            socket.end(
                `HTTP/1.1 ${status} ${reason}\r\n` +
                'Connection: close\r\n' +
                'Cache-Control: no-store\r\n' +
                authenticateHeader +
                retryHeader +
                'Content-Length: 0\r\n\r\n'
            );

            const timer = setTimeout(
                () => socket.destroy(),
                1000
            );

            timer.unref();

            socket.once('close', () => {

                clearTimeout(timer);

            });

        } catch {

            socket.destroy();

        }
    }

    getConnectionCount(): number {

        return this.connections.size;

    }

    getPendingCount(): number {

        return this.pending.size;

    }

    beforeApplicationShutdown(): Promise<void> {

        if (!this.shutdownPromise) {

            this.stopping = true;

            this.shutdownPromise =
                this.shutdownGateway();

        }

        return this.shutdownPromise;
    }

    private async shutdownGateway(): Promise<void> {

        const deadline =
            performance.now() +
            this.shutdownBudgetMs;

        const remaining = (
            limit: number
        ): number => Math.max(
            0,
            Math.min(
                limit,
                deadline - performance.now()
            )
        );

        this.logger.log(
            'OCPP graceful shutdown started'
        );

        if (this.pingTimer) {

            clearInterval(this.pingTimer);

            this.pingTimer = undefined;

        }

        // Keep the upgrade listener attached until
        // the shutdown finally block. The stopping
        // guard rejects new upgrades immediately.

        for (const pending of this.pending.values()) {

            pending.cancelled = true;

            clearTimeout(pending.timer);

            pending.socket.destroy();

        }

        this.pending.clear();

        const closing =
            Array.from(this.connections.values());

        for (const connection of closing) {

            connection.disconnectReason =
                'gateway_shutdown';

            if (connection.bootDeadlineTimer) {

                clearTimeout(
                    connection.bootDeadlineTimer
                );

                connection.bootDeadlineTimer =
                    undefined;

            }
        }

        try {

            // Queued messages cannot begin new
            // processing after stopping is set.

            const drained =
                await this.drainLifecycleTasks(
                    performance.now() +
                    remaining(this.shutdownDrainMs)
                );

            if (!drained) {

                this.logger.warn(
                    'OCPP shutdown drain deadline reached'
                );

            }

            // Stop all remaining protocol activity.

            for (const connection of closing) {

                connection.messageFailed = true;

                connection.disconnectReason =
                    'gateway_shutdown';

                connection.replay.clear();

            }

            const socketTasks = closing.map(
                connection => {

                    const socket = connection.socket;

                    return new Promise<void>(resolve => {

                        if (
                            socket.readyState ===
                                WebSocket.CLOSED
                        ) {
                            resolve();
                            return;
                        }

                        socket.once('close', resolve);

                        try {

                            if (
                                socket.readyState ===
                                    WebSocket.OPEN
                            ) {

                                socket.close(
                                    1001,
                                    'Gateway shutdown'
                                );

                            } else if (
                                socket.readyState ===
                                    WebSocket.CONNECTING
                            ) {

                                socket.terminate();

                            }

                        } catch {

                            socket.terminate();

                        }
                    });
                }
            );

            const socketsClosed =
                await this.waitWithin(
                    Promise.allSettled(socketTasks),
                    remaining(this.shutdownSocketMs)
                );

            if (!socketsClosed) {

                this.logger.warn(
                    'OCPP socket close deadline reached'
                );

            }

            for (const connection of closing) {

                if (
                    connection.socket.readyState !==
                        WebSocket.CLOSED
                ) {

                    connection.socket.terminate();

                }
            }

            // Only shutdown workers own cleanup
            // for connections in this snapshot.

            const cleanupDeadline =
                performance.now() +
                remaining(this.shutdownCleanupMs);

            let index = 0;

            const cleanupWorkers = Array.from(
                {
                    length: Math.min(
                        2,
                        closing.length
                    )
                },
                async () => {

                    while (
                        index < closing.length &&
                        performance.now() <
                            cleanupDeadline
                    ) {

                        const connection =
                            closing[index++];

                        await this.closePersisted(
                            connection.connectionId,
                            'gateway_shutdown'
                        );

                    }
                }
            );

            const cleanupTask =
                Promise.all(cleanupWorkers)
                    .then(() => undefined);

            this.track(cleanupTask);

            const cleanupCompleted =
                await this.waitWithin(
                    cleanupTask,
                    Math.max(
                        0,
                        cleanupDeadline -
                            performance.now()
                    )
                );

            if (
                !cleanupCompleted ||
                index < closing.length
            ) {

                this.logger.warn(
                    'OCPP shutdown cleanup deferred to lease recovery'
                );

            }

            const finalDrain =
                await this.drainLifecycleTasks(
                    deadline
                );

            if (!finalDrain) {

                this.logger.warn(
                    'OCPP shutdown tasks remain pending'
                );

            }

        } finally {

            for (const connection of closing) {

                connection.messageFailed = true;

                connection.replay.clear();

                if (
                    connection.socket.readyState !==
                        WebSocket.CLOSED
                ) {

                    connection.socket.terminate();

                }
            }

            this.connections.clear();

            this.pending.clear();

            const wss = this.wss;

            this.wss = null;

            if (wss) {

                const serverClose =
                    new Promise<void>(resolve => {

                        try {

                            wss.close(() => resolve());

                        } catch {

                            resolve();

                        }
                    });

                await this.waitWithin(
                    serverClose,
                    remaining(1000)
                );

            }

            if (this.server) {

                this.server.removeListener(
                    'upgrade',
                    this.handleUpgrade
                );

                this.server = null;

            }

            this.logger.log(
                'OCPP gateway shutdown completed'
            );
        }
    }
}
