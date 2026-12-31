import { TextDecoder } from 'node:util';

import { RawData } from 'ws';

import { OCPP_CONFIG } from './ocpp.config';

import {
    OcppMessage,
    OcppMessageType,
    OcppPayload,
    OcppCallResult,
    OcppCallError
} from './ocpp.types';

// DGCHARGE_OCPP_COMMON_CODEC_V1

export type OcppDecodeFailure =
    | 'invalid_utf8'
    | 'invalid_json'
    | 'invalid_envelope'
    | 'invalid_message_type'
    | 'invalid_message_id'
    | 'invalid_action'
    | 'invalid_payload'
    | 'invalid_error'
    | 'payload_too_large'
    | 'payload_too_complex';

export type OcppDecodeResult =
    | {
        ok: true;
        message: OcppMessage;
    }
    | {
        ok: false;
        reason: OcppDecodeFailure;
        messageId?: string;
    };

export type OcppErrorCode =
    | 'NotImplemented'
    | 'NotSupported'
    | 'InternalError'
    | 'ProtocolError'
    | 'SecurityError'
    | 'FormationViolation'
    | 'FormatViolation'
    | 'PropertyConstraintViolation'
    | 'OccurrenceConstraintViolation'
    | 'OccurenceConstraintViolation'
    | 'TypeConstraintViolation'
    | 'GenericError'
    | 'MessageTypeNotSupported'
    | 'RpcFrameworkError';

const MAX_MESSAGE_ID_LENGTH = 36;

const MAX_ACTION_LENGTH = 100;

const MAX_ERROR_CODE_LENGTH = 100;

const MAX_ERROR_DESCRIPTION_LENGTH = 1024;

const MAX_JSON_DEPTH = 24;

const MAX_JSON_NODES = 20000;

const decoder = new TextDecoder(
    'utf-8',
    { fatal: true }
);

function isObject(
    value: unknown
): value is OcppPayload {

    return value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value);
}

export function validMessageId(
    value: unknown
): value is string {

    return typeof value === 'string' &&
        value.length >= 1 &&
        value.length <= MAX_MESSAGE_ID_LENGTH &&
        !/[\u0000-\u001f\u007f]/.test(value);
}

function validAction(
    value: unknown
): value is string {

    return typeof value === 'string' &&
        value.length <= MAX_ACTION_LENGTH &&
        /^[A-Za-z][A-Za-z0-9]*$/.test(value);
}

function validErrorCode(
    value: unknown
): value is string {

    return typeof value === 'string' &&
        value.length <= MAX_ERROR_CODE_LENGTH &&
        /^[A-Za-z][A-Za-z0-9]*$/.test(value);
}

function validErrorDescription(
    value: unknown
): value is string {

    return typeof value === 'string' &&
        value.length <= MAX_ERROR_DESCRIPTION_LENGTH;
}

function safeJsonStructure(
    value: unknown
): boolean {

    const stack: Array<{
        value: unknown;
        depth: number;
    }> = [
        {
            value,
            depth: 0
        }
    ];

    let nodes = 0;

    while (stack.length > 0) {

        const current = stack.pop()!;

        nodes++;

        if (
            nodes > MAX_JSON_NODES ||
            current.depth > MAX_JSON_DEPTH
        ) {
            return false;
        }

        const item = current.value;

        if (
            item === null ||
            typeof item === 'string' ||
            typeof item === 'boolean'
        ) {
            continue;
        }

        if (typeof item === 'number') {

            if (!Number.isFinite(item)) {
                return false;
            }

            continue;
        }

        if (Array.isArray(item)) {

            if (
                item.length >
                    MAX_JSON_NODES - nodes - stack.length
            ) {
                return false;
            }

            for (const child of item) {

                stack.push({
                    value: child,
                    depth: current.depth + 1
                });
            }

            continue;
        }

        if (isObject(item)) {

            const keys = Object.keys(item);

            if (
                keys.length >
                    MAX_JSON_NODES - nodes - stack.length
            ) {
                return false;
            }

            for (const key of keys) {

                if (
                    key === '__proto__' ||
                    key === 'constructor' ||
                    key === 'prototype'
                ) {
                    return false;
                }

                stack.push({
                    value: item[key],
                    depth: current.depth + 1
                });
            }

            continue;
        }

        return false;
    }

    return true;
}

function rawLength(
    data: RawData
): number {

    if (Array.isArray(data)) {

        return data.reduce(
            (total, part) => total + part.length,
            0
        );
    }

    return data.byteLength;
}

function rawBuffer(
    data: RawData
): Buffer {

    if (Buffer.isBuffer(data)) {
        return data;
    }

    if (Array.isArray(data)) {
        return Buffer.concat(data);
    }

    return Buffer.from(data);
}

export function decodeOcppMessage(
    data: RawData
): OcppDecodeResult {

    if (
        rawLength(data) >
            OCPP_CONFIG.maxPayloadBytes
    ) {

        return {
            ok: false,
            reason: 'payload_too_large'
        };
    }

    let text: string;

    try {

        text = decoder.decode(
            rawBuffer(data)
        );

    } catch {

        return {
            ok: false,
            reason: 'invalid_utf8'
        };
    }

    let value: unknown;

    try {

        value = JSON.parse(text);

    } catch {

        return {
            ok: false,
            reason: 'invalid_json'
        };
    }

    if (
        !Array.isArray(value) ||
        value.length < 2
    ) {

        return {
            ok: false,
            reason: 'invalid_envelope'
        };
    }

    const type = value[0];

    const messageId = value[1];

    if (!validMessageId(messageId)) {

        return {
            ok: false,
            reason: 'invalid_message_id'
        };
    }

    if (!safeJsonStructure(value)) {

        return {
            ok: false,
            reason: 'payload_too_complex',
            messageId
        };
    }

    switch (type) {

        case OcppMessageType.CALL: {

            if (value.length !== 4) {

                return {
                    ok: false,
                    reason: 'invalid_envelope',
                    messageId
                };
            }

            if (!validAction(value[2])) {

                return {
                    ok: false,
                    reason: 'invalid_action',
                    messageId
                };
            }

            if (!isObject(value[3])) {

                return {
                    ok: false,
                    reason: 'invalid_payload',
                    messageId
                };
            }

            return {
                ok: true,
                message: [
                    OcppMessageType.CALL,
                    messageId,
                    value[2],
                    value[3]
                ]
            };
        }

        case OcppMessageType.CALLRESULT: {

            if (value.length !== 3) {

                return {
                    ok: false,
                    reason: 'invalid_envelope',
                    messageId
                };
            }

            if (!isObject(value[2])) {

                return {
                    ok: false,
                    reason: 'invalid_payload',
                    messageId
                };
            }

            return {
                ok: true,
                message: [
                    OcppMessageType.CALLRESULT,
                    messageId,
                    value[2]
                ]
            };
        }

        case OcppMessageType.CALLERROR: {

            if (value.length !== 5) {

                return {
                    ok: false,
                    reason: 'invalid_envelope',
                    messageId
                };
            }

            if (
                !validErrorCode(value[2]) ||
                !validErrorDescription(value[3])
            ) {

                return {
                    ok: false,
                    reason: 'invalid_error',
                    messageId
                };
            }

            if (!isObject(value[4])) {

                return {
                    ok: false,
                    reason: 'invalid_payload',
                    messageId
                };
            }

            return {
                ok: true,
                message: [
                    OcppMessageType.CALLERROR,
                    messageId,
                    value[2],
                    value[3],
                    value[4]
                ]
            };
        }

        default:

            return {
                ok: false,
                reason: 'invalid_message_type',
                messageId
            };
    }
}

export function encodeOcppMessage(
    message: OcppMessage
): string {

    if (!safeJsonStructure(message)) {

        throw new Error(
            'Invalid outgoing OCPP structure'
        );
    }

    const text = JSON.stringify(message);

    if (
        Buffer.byteLength(text, 'utf8') >
            OCPP_CONFIG.maxPayloadBytes
    ) {

        throw new Error(
            'Outgoing OCPP message too large'
        );
    }

    const validated = decodeOcppMessage(
        Buffer.from(text, 'utf8')
    );

    if (!validated.ok) {

        throw new Error(
            'Invalid outgoing OCPP envelope'
        );
    }

    return text;
}

export function createCallResult(
    messageId: string,
    payload: OcppPayload
): OcppCallResult {

    if (
        !validMessageId(messageId) ||
        !isObject(payload) ||
        !safeJsonStructure(payload)
    ) {

        throw new Error(
            'Invalid OCPP result'
        );
    }

    return [
        OcppMessageType.CALLRESULT,
        messageId,
        payload
    ];
}

export function createCallError(
    messageId: string,
    errorCode: OcppErrorCode,
    description: string,
    details: OcppPayload = {}
): OcppCallError {

    if (
        !validMessageId(messageId) ||
        !validErrorCode(errorCode) ||
        !validErrorDescription(description) ||
        !isObject(details) ||
        !safeJsonStructure(details)
    ) {

        throw new Error(
            'Invalid OCPP error response'
        );
    }

    return [
        OcppMessageType.CALLERROR,
        messageId,
        errorCode,
        description,
        details
    ];
}