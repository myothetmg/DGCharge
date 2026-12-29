import { useState } from 'react';
import {
    CheckCircle2,
    ShieldCheck,
    ArrowRight,
    AlertTriangle
} from 'lucide-react';

import { Modal } from '../administration/Catalog';
import ChargerOcppCredentialTab from './ChargerOcppCredentialTab';
import './charger-registration-success.css';

type Props = {
    id: string | null;
    code: string;
    identity: string;
    token: string;
    my: boolean;
    permissions: string[];
    close: () => void;
};

export default function ChargerRegistrationSuccess({
    id,
    code,
    identity,
    token,
    my,
    permissions,
    close
}: Props) {
    const t = (en: string, mm: string) => my ? mm : en;

    const [stage, setStage] =
        useState<'success' | 'credential'>('success');

    const [maximized, setMaximized] = useState(false);

    const canConfigure =
        id !== null &&
        [
            'charger.view',
            'ocpp.identity.view',
            'ocpp.credential.view'
        ].every(p => permissions.includes(p));

    function finish() {
        if (
            stage === 'credential' &&
            !window.confirm(t(
                'Close configuration? Make sure any generated password has been saved securely.',
                'Configuration ပိတ်မည်လား။ ထုတ်ထားသော Password ကို လုံခြုံစွာ သိမ်းဆည်းပြီးကြောင်း စစ်ဆေးပါ။'
            ))
        ) {
            return;
        }

        close();
    }

    return (
        <Modal
            title={stage === 'success'
                ? t(
                    'Registration Completed',
                    'မှတ်ပုံတင်ခြင်း ပြီးစီးပါပြီ'
                )
                : 'OCPP Configuration'
            }
            close={finish}
            chargerWorkspace={{
                maximized,
                toggle: () => setMaximized(v => !v),
                subtitle: code
            }}
        >
            <div className="dg-registration-success">

                {stage === 'success' && (
                    <>
                        <div className="dg-reg-success-header">
                            <CheckCircle2 size={42} />

                            <h3>
                                {t(
                                    'Charger registered successfully',
                                    'အားသွင်းစက် မှတ်ပုံတင်ပြီးပါပြီ'
                                )}
                            </h3>

                            <p>
                                {t(
                                    'The registration request was accepted. Continue to configure the charger credentials.',
                                    'အားသွင်းစက် မှတ်ပုံတင်ခြင်း အောင်မြင်ပါသည်။ Credential သတ်မှတ်ခြင်းကို ဆက်လုပ်နိုင်ပါသည်။'
                                )}
                            </p>
                        </div>

                        <div className="dg-reg-summary">
                            <div>
                                <span>
                                    {t('Charger Code', 'စက်ကုဒ်')}
                                </span>
                                <strong>{code}</strong>
                            </div>

                            <div>
                                <span>OCPP Identity</span>
                                <strong>{identity}</strong>
                            </div>

                            <div>
                                <span>
                                    {t('Initial Status', 'ကနဦး အခြေအနေ')}
                                </span>
                                <strong>
                                    {t('Disabled', 'ပိတ်ထားသည်')}
                                </strong>
                            </div>

                            <div>
                                <span>
                                    {t('Credential Provisioning', 'Credential သတ်မှတ်ခြင်း')}
                                </span>
                                <strong>
                                    {t('Pending', 'ဆောင်ရွက်ရန် ကျန်ရှိသည်')}
                                </strong>
                            </div>
                        </div>

                        <div className="dg-reg-info">
                            <ShieldCheck size={20} />

                            <div>
                                <strong>
                                    {t(
                                        'Secure OCPP Configuration',
                                        'လုံခြုံသော OCPP Configuration'
                                    )}
                                </strong>

                                <p>
                                    {t(
                                        'Select Physical Charger or Simulator, then generate an authentication password.',
                                        'Physical Charger သို့မဟုတ် Simulator သတ်မှတ်ပြီး Authentication Password ထုတ်ပေးနိုင်ပါသည်။'
                                    )}
                                </p>
                            </div>
                        </div>

                        {!canConfigure && (
                            <div className="dg-reg-warning">
                                <AlertTriangle size={18} />

                                <span>
                                    {id === null
                                        ? t(
                                            'Registration succeeded, but the charger ID was not available in the response. Open the charger from the list to continue.',
                                            'မှတ်ပုံတင်ခြင်း အောင်မြင်သော်လည်း Response တွင် Charger ID မရရှိပါ။ Charger List မှတစ်ဆင့် ဆက်လက်လုပ်ဆောင်ပါ။'
                                        )
                                        : t(
                                            'Credential configuration requires additional permissions.',
                                            'Credential သတ်မှတ်ရန် ထပ်ဆောင်းခွင့်ပြုချက် လိုအပ်ပါသည်။'
                                        )
                                    }
                                </span>
                            </div>
                        )}

                        <div className="dg-reg-actions">
                            <button
                                type="button"
                                onClick={finish}
                            >
                                {t(
                                    'Configure Later',
                                    'နောက်မှ သတ်မှတ်ရန်'
                                )}
                            </button>

                            <button
                                type="button"
                                className="dg-reg-primary"
                                disabled={!canConfigure}
                                onClick={() => setStage('credential')}
                            >
                                {t(
                                    'Continue to OCPP Configuration',
                                    'OCPP Configuration ဆက်လုပ်ရန်'
                                )}
                                <ArrowRight size={16} />
                            </button>
                        </div>
                    </>
                )}

                {stage === 'credential' && canConfigure && id && (
                    <>
                        <div className="dg-reg-progress">
                            <CheckCircle2 size={18} />

                            <span>
                                {t(
                                    'Registration completed',
                                    'မှတ်ပုံတင်ခြင်း ပြီးစီးပါပြီ'
                                )}
                            </span>

                            <ArrowRight size={16} />

                            <strong>
                                {t(
                                    'Credential Provisioning',
                                    'Credential သတ်မှတ်ခြင်း'
                                )}
                            </strong>
                        </div>

                        <ChargerOcppCredentialTab
                            key={id}
                            id={id}
                            token={token}
                            my={my}
                            permissions={permissions}
                        />

                        <div className="dg-reg-info">
                            <AlertTriangle size={18} />

                            <p>
                                {t(
                                    'The charger remains disabled. Live connection verification will be available after OCPP Gateway implementation.',
                                    'Charger ကို Disabled အနေဖြင့် ထားရှိပါမည်။ OCPP Gateway တည်ဆောက်ပြီးမှ Live Connection စစ်ဆေးနိုင်ပါမည်။'
                                )}
                            </p>
                        </div>

                        <div className="dg-reg-actions">
                            <button
                                type="button"
                                className="dg-reg-primary"
                                onClick={finish}
                            >
                                {t(
                                    'Finish & Return to Chargers',
                                    'ပြီးစီး၍ Charger List သို့ ပြန်ရန်'
                                )}
                            </button>
                        </div>
                    </>
                )}
            </div>
        </Modal>
    );
}