import { useEffect, useRef, useState } from 'react';
import {
    ShieldCheck,
    KeyRound,
    RefreshCw,
    Copy,
    AlertTriangle,
    X
} from 'lucide-react';

import './charger-ocpp-credential.css';

type DeviceType = 'unclassified' | 'physical' | 'simulator';
type Operation = 'classify' | 'generate' | 'rotate' | 'revoke';

type CredentialState = {
    charger_id: string;
    ocpp_charger_id: string;
    identity: string;
    device_type: DeviceType;
    manual_status: string;
    connection_status: string;
    active_credential: boolean;
    active_version: number | null;
    last_version: number;
    revision: string;
};

type Props = {
    id: string;
    token: string;
    my: boolean;
    permissions: string[];
};

function normalize(value: any, id: string): CredentialState {
    if (
        !value ||
        value.charger_id !== id ||
        typeof value.ocpp_charger_id !== 'string' ||
        typeof value.identity !== 'string' ||
        !['unclassified', 'physical', 'simulator']
            .includes(value.device_type) ||
        typeof value.manual_status !== 'string' ||
        typeof value.connection_status !== 'string' ||
        typeof value.active_credential !== 'boolean' ||
        !Number.isSafeInteger(value.last_version) ||
        value.last_version < 0 ||
        !/^[a-f0-9]{64}$/.test(value.revision ?? '') ||
        (
            value.active_credential
                ? !Number.isSafeInteger(value.active_version) ||
                  value.active_version !== value.last_version ||
                  value.active_version < 1
                : value.active_version !== null
        )
    ) {
        throw new Error('Invalid credential response');
    }

    return {
        charger_id: value.charger_id,
        ocpp_charger_id: value.ocpp_charger_id,
        identity: value.identity,
        device_type: value.device_type,
        manual_status: value.manual_status,
        connection_status: value.connection_status,
        active_credential: value.active_credential,
        active_version: value.active_version,
        last_version: value.last_version,
        revision: value.revision
    };
}

export default function ChargerOcppCredentialTab({
    id, token, my, permissions
}: Props) {
    const t = (en: string, mm: string) => my ? mm : en;

    const allowed = [
        'charger.view',
        'ocpp.identity.view',
        'ocpp.credential.view'
    ].every(p => permissions.includes(p));

    const [state, setState] =
        useState<CredentialState | null>(null);

    const [device, setDevice] =
        useState<DeviceType>('unclassified');

    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [failure, setFailure] = useState('');
    const [notice, setNotice] = useState('');
    const [revision, setRevision] = useState(0);

    const [confirmation, setConfirmation] =
        useState<Operation | null>(null);

    const [secret, setSecret] = useState<{
        username: string;
        password: string;
    } | null>(null);

    const pending = useRef(false);
    const mutationController = useRef<AbortController | null>(null);
    const alive = useRef(true);

    const base = `/api/v1/chargers/${encodeURIComponent(id)}`;

    useEffect(() => {
        alive.current = true;

        return () => {
            alive.current = false;
            mutationController.current?.abort();
        };
    }, [id, token, allowed]);

    useEffect(() => {
        if (!secret) return;

        const timer = window.setTimeout(
            () => setSecret(null),
            120000
        );

        return () => window.clearTimeout(timer);
    }, [secret]);

    useEffect(() => {
        const controller = new AbortController();
        let active = true;

        setState(null);
        setSecret(null);
        setConfirmation(null);
        setFailure('');
        setLoading(true);

        if (!allowed) {
            setLoading(false);
            return () => controller.abort();
        }

        const timeout = window.setTimeout(
            () => controller.abort(),
            15000
        );

        void (async () => {
            try {
                const response = await fetch(
                    `${base}/ocpp-credential`,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`
                        },
                        cache: 'no-store',
                        redirect: 'error',
                        signal: controller.signal
                    }
                );

                if (!response.ok) {
                    throw new Error(String(response.status));
                }

                const result = await response.json();

                if (
                    result.success !== true ||
                    'password' in (result.data ?? {}) ||
                    'password_hash' in (result.data ?? {})
                ) {
                    throw new Error('Invalid response');
                }

                const data = normalize(result.data, id);

                if (active) {
                    setState(data);
                    setDevice(data.device_type);
                }
            } catch {
                if (active) setFailure('load');
            } finally {
                window.clearTimeout(timeout);
                if (active) setLoading(false);
            }
        })();

        return () => {
            active = false;
            window.clearTimeout(timeout);
            controller.abort();
        };
    }, [base, id, token, allowed, revision]);

    const editable =
        state?.manual_status === 'disabled' &&
        state?.connection_status === 'disconnected';

    const classified =
        state?.device_type === 'physical' ||
        state?.device_type === 'simulator';

    const locked = busy || loading || secret !== null;

    const canClassify =
        allowed &&
        editable &&
        !state?.active_credential &&
        permissions.includes('ocpp.identity.update');

    const canGenerate =
        allowed &&
        editable &&
        classified &&
        !state?.active_credential &&
        permissions.includes('ocpp.credential.generate');

    const canRotate =
        allowed &&
        editable &&
        classified &&
        state?.active_credential === true &&
        permissions.includes('ocpp.credential.rotate');

    const canRevoke =
        allowed &&
        editable &&
        state?.active_credential === true &&
        permissions.includes('ocpp.credential.revoke');

    function refresh() {
        if (pending.current || secret) return;

        setNotice('');
        setRevision(value => value + 1);
    }

    async function copy(value: string) {
        try {
            await navigator.clipboard.writeText(value);
            if (alive.current) setNotice('copied');
        } catch {
            if (alive.current) setNotice('copy-failed');
        }
    }

    async function execute(operation: Operation) {
        if (!state || pending.current || locked) return;

        const permitted = {
            classify:
                canClassify &&
                device !== state.device_type &&
                device !== 'unclassified',
            generate: canGenerate,
            rotate: canRotate,
            revoke: canRevoke
        }[operation];

        if (!permitted) return;

        pending.current = true;
        setBusy(true);
        setConfirmation(null);
        setFailure('');
        setNotice('');
        setSecret(null);

        const controller = new AbortController();
        mutationController.current = controller;

        const timeout = window.setTimeout(
            () => controller.abort(),
            15000
        );

        try {
            const body = {
                expected_revision: state.revision,
                confirm: true,
                ...(operation === 'classify'
                    ? { device_type: device }
                    : {})
            };

            const path = operation === 'classify'
                ? 'ocpp-device-type'
                : `ocpp-credential/${operation}`;

            const response = await fetch(`${base}/${path}`, {
                method: operation === 'classify'
                    ? 'PATCH'
                    : 'POST',
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(body),
                cache: 'no-store',
                redirect: 'error',
                signal: controller.signal
            });

            if (!response.ok) {
                throw new Error(String(response.status));
            }

            const result = await response.json();

            if (result.success !== true) {
                throw new Error('Invalid response');
            }

            const data = normalize(result.data, id);

            const issuesPassword =
                operation === 'generate' ||
                operation === 'rotate';

            if ('password_hash' in result.data) {
                throw new Error('Unexpected response');
            }

            if (issuesPassword) {
                if (
                    !data.active_credential ||
                    data.last_version !== state.last_version + 1 ||
                    result.data.username !== data.identity ||
                    result.data.password_display_once !== true ||
                    typeof result.data.password !== 'string' ||
                    !/^[A-Za-z0-9_-]{43}$/.test(result.data.password) ||
                    !/no-store/i.test(
                        response.headers.get('cache-control') ?? ''
                    )
                ) {
                    throw new Error('Invalid credential response');
                }
            } else if ('password' in result.data) {
                throw new Error('Unexpected password');
            }

            if (
                (operation === 'revoke' && data.active_credential) ||
                (operation === 'classify' && data.device_type !== device)
            ) {
                throw new Error('Unexpected credential state');
            }

            if (!alive.current || controller.signal.aborted) return;

            setState(data);
            setDevice(data.device_type);

            if (issuesPassword) {
                setSecret({
                    username: data.identity,
                    password: result.data.password
                });

                delete result.data.password;
            }

            setNotice('saved');

        } catch {
            if (alive.current) {
                setState(null);
                setFailure('mutation');
            }
        } finally {
            window.clearTimeout(timeout);
            mutationController.current = null;
            pending.current = false;

            if (alive.current) setBusy(false);
        }
    }

    const operationName = {
        classify: t('Change device type', 'Device Type ပြောင်းရန်'),
        generate: t('Generate password', 'Password ထုတ်ရန်'),
        rotate: t('Rotate password', 'Password အသစ်ပြောင်းရန်'),
        revoke: t('Revoke credential', 'Credential ပိတ်ရန်')
    };

    const deviceLabel = (value: DeviceType) => ({
        unclassified: t('Unclassified', 'အမျိုးအစား မသတ်မှတ်ရသေးပါ'),
        physical: t('Physical charger', 'လက်တွေ့ Charger'),
        simulator: 'Simulator'
    }[value]);

    const field = (label: string, value: string | number) => (
        <div className="dg-ocpp-field">
            <span>{label}</span>
            <strong>{value}</strong>
        </div>
    );

    return (
        <section className="dg-ocpp-credential">
            <div className="dg-ocpp-heading">
                <ShieldCheck size={18} />
                <strong>
                    {t('Credential Management', 'Credential စီမံခန့်ခွဲမှု')}
                </strong>

                {allowed && (
                    <button
                        type="button"
                        className="dg-ocpp-refresh"
                        disabled={locked}
                        onClick={refresh}
                        title={t('Refresh', 'ပြန်လည်ရယူရန်')}
                        aria-label={t('Refresh', 'ပြန်လည်ရယူရန်')}
                    >
                        <RefreshCw size={15} />
                    </button>
                )}
            </div>

            {!allowed && (
                <p className="dg-ocpp-message">
                    {t(
                        'Credential access is not permitted.',
                        'Credential ကြည့်ရှုခွင့် မရှိပါ။'
                    )}
                </p>
            )}

            {allowed && loading && (
                <p className="dg-ocpp-message">
                    {t(
                        'Loading credentials...',
                        'အချက်အလက် ရယူနေပါသည်...'
                    )}
                </p>
            )}

            {allowed && failure && (
                <div className="dg-ocpp-warning" role="alert">
                    <AlertTriangle size={17} />
                    <div>
                        {failure === 'mutation'
                            ? t(
                                'Operation result is uncertain. Refresh before retrying. If a password was generated but lost, rotate it.',
                                'လုပ်ဆောင်မှုရလဒ် မသေချာပါ။ Refresh လုပ်ပြီးမှ ဆက်လုပ်ပါ။ Password ပျောက်ဆုံးပါက Rotate လုပ်ပါ။'
                            )
                            : t(
                                'Unable to load credential configuration.',
                                'Credential အချက်အလက် ရယူ၍မရပါ။'
                            )
                        }
                    </div>

                    <button
                        type="button"
                        onClick={refresh}
                        disabled={busy}
                    >
                        {t('Refresh', 'ပြန်ရယူရန်')}
                    </button>
                </div>
            )}

            {allowed && state && !loading && (
                <>
                    <div className="dg-ocpp-grid">
                        {field(
                            t('Username', 'အသုံးပြုသူအမည်'),
                            state.identity
                        )}

                        {field(
                            t('Device type', 'Device အမျိုးအစား'),
                            deviceLabel(state.device_type)
                        )}

                        {field(
                            t('Manual status', 'Manual အခြေအနေ'),
                            state.manual_status
                        )}

                        {field(
                            t('Connection status', 'ချိတ်ဆက်မှု'),
                            state.connection_status
                        )}

                        {field(
                            t('Credential status', 'Credential အခြေအနေ'),
                            state.active_credential
                                ? t('Active', 'အသုံးပြုနိုင်သည်')
                                : state.last_version > 0
                                    ? t('Revoked', 'ပိတ်ထားသည်')
                                    : t('Not generated', 'မထုတ်ရသေးပါ')
                        )}

                        {field(
                            t('Active version', 'လက်ရှိ Version'),
                            state.active_version ?? '-'
                        )}

                        {field(
                            t('Last version', 'နောက်ဆုံး Version'),
                            state.last_version
                        )}
                    </div>

                    <div className="dg-ocpp-url">
                        <span>
                            {t(
                                'Planned development URL - gateway not running',
                                'Development URL - Gateway မတည်ဆောက်ရသေးပါ'
                            )}
                        </span>

                        <div>
                            <code>
                                {`ws://127.0.0.1:9000/ocpp/${encodeURIComponent(state.identity)}`}
                            </code>

                            <button
                                type="button"
                                aria-label={t('Copy URL', 'URL ကူးယူရန်')}
                                onClick={() => void copy(
                                    `ws://127.0.0.1:9000/ocpp/${encodeURIComponent(state.identity)}`
                                )}
                            >
                                <Copy size={15} />
                            </button>
                        </div>
                    </div>

                    {permissions.includes('ocpp.identity.update') && (
                        <div className="dg-ocpp-classify">
                            <label>
                                {t('Device classification', 'Device အမျိုးအစား')}

                                <select
                                    value={device}
                                    disabled={
                                        !canClassify ||
                                        locked ||
                                        confirmation !== null
                                    }
                                    onChange={event =>
                                        setDevice(
                                            event.target.value as DeviceType
                                        )
                                    }
                                >
                                    <option value="unclassified" disabled>
                                        {deviceLabel('unclassified')}
                                    </option>

                                    <option value="physical">
                                        {deviceLabel('physical')}
                                    </option>

                                    <option value="simulator">
                                        Simulator
                                    </option>
                                </select>
                            </label>

                            <button
                                type="button"
                                disabled={
                                    !canClassify ||
                                    locked ||
                                    confirmation !== null ||
                                    device === state.device_type ||
                                    device === 'unclassified'
                                }
                                onClick={() => setConfirmation('classify')}
                            >
                                {t('Apply', 'သတ်မှတ်ရန်')}
                            </button>
                        </div>
                    )}

                    {!editable && (
                        <p className="dg-ocpp-message">
                            {t(
                                'Disable and disconnect the charger before changing credentials.',
                                'Credential ပြောင်းရန် Charger ကို Disabled နှင့် Disconnected ဖြစ်စေရပါမည်။'
                            )}
                        </p>
                    )}

                    {!classified && (
                        <p className="dg-ocpp-message">
                            {t(
                                'Select Physical charger or Simulator before generating a password.',
                                'Password မထုတ်မီ Device အမျိုးအစား သတ်မှတ်ပါ။'
                            )}
                        </p>
                    )}

                    <div className="dg-ocpp-actions">
                        {permissions.includes('ocpp.credential.generate') && (
                            <button
                                type="button"
                                className="dg-ocpp-primary"
                                disabled={
                                    !canGenerate ||
                                    locked ||
                                    confirmation !== null
                                }
                                onClick={() => setConfirmation('generate')}
                            >
                                <KeyRound size={15} />
                                {operationName.generate}
                            </button>
                        )}

                        {permissions.includes('ocpp.credential.rotate') && (
                            <button
                                type="button"
                                disabled={
                                    !canRotate ||
                                    locked ||
                                    confirmation !== null
                                }
                                onClick={() => setConfirmation('rotate')}
                            >
                                <RefreshCw size={15} />
                                {operationName.rotate}
                            </button>
                        )}

                        {permissions.includes('ocpp.credential.revoke') && (
                            <button
                                type="button"
                                className="dg-ocpp-danger"
                                disabled={
                                    !canRevoke ||
                                    locked ||
                                    confirmation !== null
                                }
                                onClick={() => setConfirmation('revoke')}
                            >
                                {operationName.revoke}
                            </button>
                        )}
                    </div>

                    {confirmation && (
                        <div className="dg-ocpp-confirm" role="group">
                            <strong>{operationName[confirmation]}</strong>

                            <p>
                                {confirmation === 'rotate' ||
                                 confirmation === 'revoke'
                                    ? t(
                                        'The current credential will be revoked.',
                                        'လက်ရှိ Credential ကို ပိတ်သိမ်းပါမည်။'
                                    )
                                    : confirmation === 'classify'
                                        ? deviceLabel(device)
                                        : t(
                                            'Confirm password generation.',
                                            'Password ထုတ်ရန် အတည်ပြုပါ။'
                                        )
                                }
                            </p>

                            <div className="dg-ocpp-actions">
                                <button
                                    type="button"
                                    onClick={() => setConfirmation(null)}
                                >
                                    {t('Cancel', 'မလုပ်တော့ပါ')}
                                </button>

                                <button
                                    type="button"
                                    className="dg-ocpp-primary"
                                    disabled={locked}
                                    onClick={() => void execute(confirmation)}
                                >
                                    {t('Confirm', 'အတည်ပြုရန်')}
                                </button>
                            </div>
                        </div>
                    )}

                    {busy && (
                        <p role="status" className="dg-ocpp-message">
                            {t('Processing...', 'လုပ်ဆောင်နေပါသည်...')}
                        </p>
                    )}

                    {secret && (
                        <div className="dg-ocpp-secret" role="group">
                            <div className="dg-ocpp-secret-heading">
                                <strong>
                                    {t(
                                        'One-time password',
                                        'တစ်ကြိမ်သာ ပြသမည့် Password'
                                    )}
                                </strong>

                                <button
                                    type="button"
                                    onClick={() => setSecret(null)}
                                    aria-label={t(
                                        'Close password',
                                        'Password ပိတ်ရန်'
                                    )}
                                >
                                    <X size={17} />
                                </button>
                            </div>

                            <p>
                                {t(
                                    'Save this password securely now. It cannot be retrieved again. This panel clears after two minutes.',
                                    'Password ကို လုံခြုံစွာ သိမ်းဆည်းပါ။ နောက်တစ်ကြိမ် ပြန်ကြည့်၍မရပါ။ နှစ်မိနစ်ကြာလျှင် အလိုအလျောက် ပျောက်သွားပါမည်။'
                                )}
                            </p>

                            <label>
                                {t('Username', 'အသုံးပြုသူအမည်')}

                                <input
                                    readOnly
                                    autoComplete="off"
                                    value={secret.username}
                                />
                            </label>

                            <label>
                                Password

                                <input
                                    readOnly
                                    autoComplete="off"
                                    spellCheck={false}
                                    value={secret.password}
                                />
                            </label>

                            <div className="dg-ocpp-actions">
                                <button
                                    type="button"
                                    onClick={() => void copy(secret.password)}
                                >
                                    <Copy size={15} />
                                    {t('Copy password', 'Password ကူးယူရန်')}
                                </button>

                                <button
                                    type="button"
                                    className="dg-ocpp-primary"
                                    onClick={() => setSecret(null)}
                                >
                                    {t('Done', 'ပြီးပါပြီ')}
                                </button>
                            </div>
                        </div>
                    )}

                    {notice && (
                        <p role="status" className="dg-ocpp-message">
                            {notice === 'copied'
                                ? t(
                                    'Copied to clipboard.',
                                    'ကူးယူပြီးပါပြီ။'
                                )
                                : notice === 'copy-failed'
                                    ? t(
                                        'Copy failed.',
                                        'ကူးယူ၍မရပါ။'
                                    )
                                    : t(
                                        'Configuration updated.',
                                        'ပြောင်းလဲမှု အောင်မြင်ပါသည်။'
                                    )
                            }
                        </p>
                    )}
                </>
            )}
        </section>
    );
}