import Ajv from 'ajv';

import {
    OcppMessage,
    OcppMessageType,
    OcppPayload
} from './ocpp.types';

import {
    createCallResult,
    createCallError
} from './ocpp.codec';

import {
    AuthenticatedCharger
} from './ocpp.auth';

// DGCHARGE_OCPP16_HANDLER_V1

const HEARTBEAT_INTERVAL = 60;

const ajv = new Ajv({

    strict: true,

    allErrors: false,

    coerceTypes: false,

    removeAdditional: false,

    useDefaults: false,

    ownProperties: true

});

const validateBoot = ajv.compile({

    type: 'object',

    additionalProperties: false,

    required: [
        'chargePointVendor',
        'chargePointModel'
    ],

    properties: {

        chargePointVendor: {
            type: 'string',
            maxLength: 20
        },

        chargePointModel: {
            type: 'string',
            maxLength: 20
        },

        chargePointSerialNumber: {
            type: 'string',
            maxLength: 25
        },

        chargeBoxSerialNumber: {
            type: 'string',
            maxLength: 25
        },

        firmwareVersion: {
            type: 'string',
            maxLength: 50
        },

        iccid: {
            type: 'string',
            maxLength: 20
        },

        imsi: {
            type: 'string',
            maxLength: 20
        },

        meterType: {
            type: 'string',
            maxLength: 25
        },

        meterSerialNumber: {
            type: 'string',
            maxLength: 25
        }
    }
});

const validateHeartbeat = ajv.compile({

    type: 'object',

    additionalProperties: false,

    properties: {}

});


// DGCHARGE_OCPP16_STATUS_SCHEMA_V1

const validateStatusNotification = ajv.compile({

    type: 'object',

    additionalProperties: false,

    required: [
        'connectorId',
        'errorCode',
        'status'
    ],

    properties: {

        connectorId: {
            type: 'integer',
            minimum: 0,
            maximum: 2147483647
        },

        errorCode: {
            type: 'string',
            enum: [
                'ConnectorLockFailure',
                'EVCommunicationError',
                'GroundFailure',
                'HighTemperature',
                'InternalError',
                'LocalListConflict',
                'NoError',
                'OtherError',
                'OverCurrentFailure',
                'OverVoltage',
                'PowerMeterFailure',
                'PowerSwitchFailure',
                'ReaderFailure',
                'ResetFailure',
                'UnderVoltage',
                'WeakSignal'
            ]
        },

        status: {
            type: 'string',
            enum: [
                'Available',
                'Preparing',
                'Charging',
                'SuspendedEV',
                'SuspendedEVSE',
                'Finishing',
                'Reserved',
                'Unavailable',
                'Faulted'
            ]
        },

        timestamp: {
            type: 'string',
            minLength: 20,
            maxLength: 64
        },

        info: {
            type: 'string',
            maxLength: 50
        },

        vendorId: {
            type: 'string',
            maxLength: 255
        },

        vendorErrorCode: {
            type: 'string',
            maxLength: 50
        }
    }
});

function validStatusTimestamp(
    value: string
): boolean {

    const match =
        /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/.exec(value);

    if (!match) {
        return false;
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const hour = Number(match[4]);
    const minute = Number(match[5]);
    const second = Number(match[6]);

    if (
        year < 1 ||
        month < 1 ||
        month > 12 ||
        day < 1 ||
        hour > 23 ||
        minute > 59 ||
        second > 59
    ) {
        return false;
    }

    const leap =
        year % 4 === 0 &&
        (
            year % 100 !== 0 ||
            year % 400 === 0
        );

    const days = [
        31,
        leap ? 29 : 28,
        31,
        30,
        31,
        30,
        31,
        31,
        30,
        31,
        30,
        31
    ];

    if (day > days[month - 1]) {
        return false;
    }

    const zone = match[7];

    if (zone !== 'Z') {

        const zoneHour =
            Number(zone.slice(1, 3));

        const zoneMinute =
            Number(zone.slice(4, 6));

        if (
            zoneHour > 23 ||
            zoneMinute > 59
        ) {
            return false;
        }
    }

    return Number.isFinite(
        Date.parse(value)
    );
}

export interface Ocpp16State {

    registrationStatus:
        'unregistered' |
        'accepted' |
        'rejected';

    bootedAt: number | null;

    lastHeartbeatAt: number | null;

    vendor: string | null;

    model: string | null;

    firmwareVersion: string | null;
}

export function createOcpp16State(): Ocpp16State {

    return {

        registrationStatus: 'unregistered',

        bootedAt: null,

        lastHeartbeatAt: null,

        vendor: null,

        model: null,

        firmwareVersion: null
    };
}

export function handleOcpp16Call(

    charger: AuthenticatedCharger,

    state: Ocpp16State,

    messageId: string,

    action: string,

    payload: OcppPayload

): OcppMessage {

    if (
        charger.protocol !== 'ocpp1.6' ||
        charger.deviceType !== 'simulator'
    ) {

        return createCallError(

            messageId,

            'SecurityError',

            'Protocol access denied'

        );
    }

    switch (action) {

        case 'BootNotification': {

            if (!validateBoot(payload)) {

                return createCallError(

                    messageId,

                    'FormationViolation',

                    'Invalid BootNotification payload'

                );
            }

            const now = Date.now();

            // Development registration only.
            // No charging authorization is granted.

            state.registrationStatus =
                'accepted';

            state.bootedAt = now;

            state.lastHeartbeatAt = null;

            state.vendor =
                payload.chargePointVendor as string;

            state.model =
                payload.chargePointModel as string;

            state.firmwareVersion =
                typeof payload.firmwareVersion === 'string'
                    ? payload.firmwareVersion
                    : null;

            return createCallResult(

                messageId,

                {

                    status: 'Accepted',

                    currentTime:
                        new Date(now).toISOString(),

                    interval:
                        HEARTBEAT_INTERVAL

                }
            );
        }

        case 'Heartbeat': {

            if (!validateHeartbeat(payload)) {

                return createCallError(

                    messageId,

                    'FormationViolation',

                    'Invalid Heartbeat payload'

                );
            }

            if (
                state.registrationStatus !==
                    'accepted'
            ) {

                return createCallError(

                    messageId,

                    'SecurityError',

                    'BootNotification required'

                );
            }

            const now = Date.now();

            state.lastHeartbeatAt = now;

            return createCallResult(

                messageId,

                {

                    currentTime:
                        new Date(now).toISOString()

                }
            );
        }

        case 'StatusNotification': {

            if (!validateStatusNotification(payload)) {

                return createCallError(
                    messageId,
                    'FormationViolation',
                    'Invalid StatusNotification payload'
                );
            }

            if (
                state.registrationStatus !==
                    'accepted'
            ) {

                return createCallError(
                    messageId,
                    'SecurityError',
                    'BootNotification required'
                );
            }

            if (
                payload.connectorId === 0 &&
                ![
                    'Available',
                    'Unavailable',
                    'Faulted'
                ].includes(payload.status as string)
            ) {

                return createCallError(
                    messageId,
                    'PropertyConstraintViolation',
                    'Invalid charger-level status'
                );
            }

            if (
                typeof payload.timestamp === 'string' &&
                !validStatusTimestamp(payload.timestamp)
            ) {

                return createCallError(
                    messageId,
                    'PropertyConstraintViolation',
                    'Invalid status timestamp'
                );
            }

            // Persistence is owned by the gateway.
            // Do not modify charging or protocol state.

            return createCallResult(
                messageId,
                {}
            );
        }

        default: {

            return createCallError(

                messageId,

                'NotImplemented',

                'Action is not implemented'

            );
        }
    }
}