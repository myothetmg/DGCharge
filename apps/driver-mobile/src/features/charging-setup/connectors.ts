import type { TranslationKey } from '../../i18n';

type OperationalStatus = StripPrefix<TranslationKey, 'status.'>;
type SelectionBlocker = StripPrefix<TranslationKey, 'chargingSetup.blocker.'>;
type StripPrefix<Key, Prefix extends string> = Key extends `${Prefix}${infer Value}` ? Value : never;

export type DetailConnector = {
  id: string;
  charger_id: string;
  charger_code: string;
  evse_id: string | null;
  evse_number: number | null;
  connector_number: number;
  connector_type: string;
  power: string | null;
  charger_power?: string | null;
  is_available?: boolean | null;
  operational_status?: OperationalStatus | null;
  selection_blocker?: SelectionBlocker | null;
  price_per_kwh: string | null;
  currency_code: string | null;
};

export function connectorStatus(connector: DetailConnector): OperationalStatus {
  if (connector.operational_status != null) return connector.operational_status;
  if (connector.is_available === true) return 'available';
  if (connector.is_available === false) return 'unavailable';
  return 'unknown';
}

export function hasTariff(connector: DetailConnector) {
  return connector.currency_code === 'MMK'
    && connector.price_per_kwh !== null
    && /^\d+(\.\d+)?$/.test(connector.price_per_kwh)
    && Number.isFinite(Number(connector.price_per_kwh));
}

export function selectionBlocker(connector: DetailConnector): SelectionBlocker | null {
  const status = connectorStatus(connector);
  if (connector.selection_blocker && connector.selection_blocker !== 'unavailable') return connector.selection_blocker;
  if (status === 'offline') return 'offline';
  if (connector.selection_blocker) return connector.selection_blocker;
  if (status === 'unknown') return 'status_unknown';
  if (connector.is_available !== true || status !== 'available') return 'unavailable';
  if (!connector.evse_id) return 'mapping_unavailable';
  if (!hasTariff(connector)) return 'tariff_unavailable';
  return null;
}
