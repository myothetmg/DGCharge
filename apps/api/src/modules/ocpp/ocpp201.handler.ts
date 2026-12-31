import Ajv from 'ajv';

import {
    OcppMessage,
    OcppPayload
} from './ocpp.types';

import {
    createCallResult,
    createCallError
} from './ocpp.codec';

import {
    AuthenticatedCharger
} from './ocpp.auth';

// DGCHARGE_OCPP201_HANDLER_V1

const HEARTBEAT_INTERVAL = 60;

const ajv = new Ajv({

    strict: true,

    allErrors: false,

    coerceTypes: false,

    removeAdditional: false,

    useDefaults: false,

    ownProperties: true

});

const customDataSchema = {

    type: 'object',

    required: ['vendorId'],

    additionalProperties: true,

    properties: {

        vendorId: {
            type: 'string',
            maxLength: 255
        }
    }
};

const validateBoot = ajv.compile({

    type: 'object',

    additionalProperties: false,

    required: [
        'chargingStation',
        'reason'
    ],

    properties: {

        customData: customDataSchema,

        reason: {

            type: 'string',

            enum: [
                'ApplicationReset',
                'FirmwareUpdate',
                'LocalReset',
                'PowerUp',
                'RemoteReset',
                'ScheduledReset',
                'Triggered',
                'Unknown',
                'Watchdog'
            ]
        },

        chargingStation: {

            type: 'object',

            additionalProperties: false,

            required: [
                'model',
                'vendorName'
            ],

            properties: {

                customData: customDataSchema,

                serialNumber: {
                    type: 'string',
                    maxLength: 25
                },

                model: {
                    type: 'string',
                    maxLength: 20
                },

                vendorName: {
                    type: 'string',
                    maxLength: 50
                },

                firmwareVersion: {
                    type: 'string',
                    maxLength: 50
                },

                modem: {

                    type: 'object',

                    additionalProperties: false,

                    properties: {

                        customData: customDataSchema,

                        iccid: {
                            type: 'string',
                            maxLength: 20
                        },

                        imsi: {
                            type: 'string',
                            maxLength: 20
                        }
                    }
                }
            }
        }
    }
});

const validateHeartbeat = ajv.compile({

    type: 'object',

    additionalProperties: false,

    properties: {

        customData: customDataSchema

    }
});


// DGCHARGE_OCPP201_STATUS_SCHEMA_V1

const validateStatusNotification = ajv.compile({

    type: 'object',

    additionalProperties: false,

    required: [
        'timestamp',
        'connectorStatus',
        'evseId',
        'connectorId'
    ],

    properties: {

        customData: customDataSchema,

        timestamp: {
            type: 'string',
            minLength: 20,
            maxLength: 64
        },

        connectorStatus: {
            type: 'string',
            enum: [
                'Available',
                'Occupied',
                'Reserved',
                'Unavailable',
                'Faulted'
            ]
        },

        evseId: {
            type: 'integer',
            minimum: 1,
            maximum: 2147483647
        },

        connectorId: {
            type: 'integer',
            minimum: 1,
            maximum: 2147483647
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

export interface Ocpp201State {

    registrationStatus:
        'unregistered' |
        'accepted' |
        'rejected';

    bootedAt: number | null;

    lastHeartbeatAt: number | null;

    vendor: string | null;

    model: string | null;

    serialNumber: string | null;

    firmwareVersion: string | null;

    bootReason: string | null;
}

export function createOcpp201State(): Ocpp201State {

    return {

        registrationStatus: 'unregistered',

        bootedAt: null,

        lastHeartbeatAt: null,

        vendor: null,

        model: null,

        serialNumber: null,

        firmwareVersion: null,

        bootReason: null

    };
}

export function handleOcpp201Call(

    charger: AuthenticatedCharger,

    state: Ocpp201State,

    messageId: string,

    action: string,

    payload: OcppPayload

): OcppMessage {

    if (
        charger.protocol !== 'ocpp2.0.1' ||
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

                    'FormatViolation',

                    'Invalid BootNotification payload'

                );
            }

            const station =
                payload.chargingStation as OcppPayload;

            const now = Date.now();

            // Development registration only.
            // No charging authorization granted.

            state.registrationStatus =
                'accepted';

            state.bootedAt = now;

            state.lastHeartbeatAt = null;

            state.vendor =
                station.vendorName as string;

            state.model =
                station.model as string;

            state.serialNumber =
                typeof station.serialNumber === 'string'
                    ? station.serialNumber
                    : null;

            state.firmwareVersion =
                typeof station.firmwareVersion === 'string'
                    ? station.firmwareVersion
                    : null;

            state.bootReason =
                payload.reason as string;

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

                    'FormatViolation',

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
                    'FormatViolation',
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
                typeof payload.timestamp !== 'string' ||
                !validStatusTimestamp(payload.timestamp)
            ) {

                return createCallError(
                    messageId,
                    'PropertyConstraintViolation',
                    'Invalid status timestamp'
                );
            }

            // Occupied is not equivalent to Charging.
            // No charging session state is modified.
            // Persistence is owned by the gateway.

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