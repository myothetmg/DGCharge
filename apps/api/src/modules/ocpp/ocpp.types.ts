export type OcppProtocol = 'ocpp1.6' | 'ocpp2.0.1';

export type OcppVersion = '1.6J' | '2.0.1';

export type OcppPayload = Record<string, unknown>;

export enum OcppMessageType {
    CALL = 2,
    CALLRESULT = 3,
    CALLERROR = 4
}

export type OcppCall = [
    OcppMessageType.CALL,
    string,
    string,
    OcppPayload
];

export type OcppCallResult = [
    OcppMessageType.CALLRESULT,
    string,
    OcppPayload
];

export type OcppCallError = [
    OcppMessageType.CALLERROR,
    string,
    string,
    string,
    OcppPayload
];

export type OcppMessage =
    | OcppCall
    | OcppCallResult
    | OcppCallError;

export const OCPP_PROTOCOLS:
    readonly OcppProtocol[] = [
        'ocpp1.6',
        'ocpp2.0.1'
    ];

export function isOcppProtocol(
    value: string
): value is OcppProtocol {
    return value === 'ocpp1.6' ||
           value === 'ocpp2.0.1';
}

export function protocolVersion(
    protocol: OcppProtocol
): OcppVersion {
    return protocol === 'ocpp1.6'
        ? '1.6J'
        : '2.0.1';
}