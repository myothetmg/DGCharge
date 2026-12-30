import { createHash } from 'node:crypto';

// DGCHARGE_OCPP_REPLAY_SERVICE_V1

interface ReplayEntry {

    fingerprint: string;

    response: string;
}

export type ReplayLookup =
    | { status: 'new' }
    | { status: 'match'; response: string }
    | { status: 'conflict' }
    | { status: 'capacity' };

function canonicalJson(value: unknown): string {

    if (value === null) {
        return 'null';
    }

    if (typeof value === 'string') {
        return JSON.stringify(value);
    }

    if (typeof value === 'boolean') {
        return value ? 'true' : 'false';
    }

    if (typeof value === 'number') {

        if (!Number.isFinite(value)) {
            throw new Error('Invalid JSON number');
        }

        return JSON.stringify(value);
    }

    if (Array.isArray(value)) {

        return '[' +
            value.map(canonicalJson).join(',') +
            ']';
    }

    if (typeof value === 'object') {

        const record =
            value as Record<string, unknown>;

        const keys =
            Object.keys(record).sort();

        return '{' +
            keys.map(key =>
                JSON.stringify(key) +
                ':' +
                canonicalJson(record[key])
            ).join(',') +
            '}';
    }

    throw new Error('Unsupported JSON value');
}

export function createReplayFingerprint(
    protocol: string,
    action: string,
    payload: unknown
): string {

    const canonical = canonicalJson([
        protocol,
        action,
        payload
    ]);

    return createHash('sha256')
        .update(canonical, 'utf8')
        .digest('hex');
}

export class OcppReplayCache {

    private readonly entries =
        new Map<string, ReplayEntry>();

    private readonly maxEntries = 4096;

    private readonly maxBytes =
        2 * 1024 * 1024;

    private usedBytes = 0;

    lookup(
        messageId: string,
        fingerprint: string
    ): ReplayLookup {

        const existing =
            this.entries.get(messageId);

        if (existing) {

            if (
                existing.fingerprint !== fingerprint
            ) {

                return { status: 'conflict' };
            }

            return {
                status: 'match',
                response: existing.response
            };
        }

        if (
            this.entries.size >= this.maxEntries ||
            this.usedBytes >= this.maxBytes
        ) {

            return { status: 'capacity' };
        }

        return { status: 'new' };
    }

    remember(
        messageId: string,
        fingerprint: string,
        response: string
    ): void {

        if (this.entries.has(messageId)) {
            throw new Error('Duplicate replay entry');
        }

        const bytes =
            Buffer.byteLength(messageId, 'utf8') +
            Buffer.byteLength(fingerprint, 'utf8') +
            Buffer.byteLength(response, 'utf8') +
            128;

        if (
            this.entries.size >= this.maxEntries ||
            this.usedBytes + bytes > this.maxBytes
        ) {

            throw new Error(
                'Replay cache capacity exceeded'
            );
        }

        this.entries.set(messageId, {
            fingerprint,
            response
        });

        this.usedBytes += bytes;
    }

    clear(): void {

        this.entries.clear();

        this.usedBytes = 0;
    }
}