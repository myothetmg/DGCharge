export const OCPP_CONFIG = Object.freeze({
    endpointPrefix: '/ocpp/',
    maxPayloadBytes: 256 * 1024,
    maxIdentityLength: 150,
    maxRequestUrlLength: 1024,
    handshakeTimeoutMs: 10000,
    pingIntervalMs: 30000,
    heartbeatIntervalSeconds: 60,
    maxConnections: 32,
    perMessageDeflate: false
});