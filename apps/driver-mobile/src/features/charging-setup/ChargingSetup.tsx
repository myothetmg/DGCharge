import { useCallback, useState, type ReactNode } from 'react';
import { ActivityIndicator, AppState, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { apiRequest } from '../../core';
import { useSession } from '../auth/session';
import { useLanguage } from '../../i18n';
import { AppButton, AppScreen, AppText, useAppTheme } from '../../ui';
import { SharedHeader } from '../../ui/SharedHeader';
import { connectorStatus, hasTariff, selectionBlocker, type DetailConnector } from './connectors';
import { canSelectVehicle, loadChargingVehicles, type ChargingVehicle } from './vehicles';

type StationDetail = {
  station_name: string;
  city: string | null;
  address_line: string | null;
  connectors: DetailConnector[];
};

const steps = ['connector', 'vehicle', 'review'] as const;

type Draft = {
  step: typeof steps[number];
  connectorId: string | null;
  vehicleId: string | null;
  notice: 'connectorLost' | 'vehicleLost' | null;
};

function reconcileDraft(draft: Draft, station?: StationDetail, vehicles?: ChargingVehicle[]): Draft {
  const connector = station?.connectors.find(item => item.id === draft.connectorId);
  const connectorLost = station !== undefined && draft.connectorId !== null && (!connector || selectionBlocker(connector) !== null);
  const vehicleLost = vehicles !== undefined && draft.vehicleId !== null && !vehicles.some(item => item.id === draft.vehicleId);

  if (connectorLost) {
    return { ...draft, step: 'connector', connectorId: null,
      vehicleId: vehicleLost ? null : draft.vehicleId, notice: 'connectorLost' };
  }
  if (vehicleLost) {
    return { ...draft, step: draft.step === 'review' ? 'vehicle' : draft.step,
      vehicleId: null, notice: 'vehicleLost' };
  }
  if (vehicles?.length === 1 && draft.vehicleId === null && draft.notice !== 'vehicleLost') {
    return { ...draft, vehicleId: vehicles[0].id };
  }
  return draft;
}

export function ChargingSetup({ stationId, close }: { stationId: string; close: () => void }) {
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  const router = useRouter();
  const { profile } = useSession();
  const driverType = profile?.driver_type;
  const [station, setStation] = useState<StationDetail | null>(null);
  const [vehicles, setVehicles] = useState<ChargingVehicle[] | null>(null);
  const [stationError, setStationError] = useState(false);
  const [vehicleError, setVehicleError] = useState(false);
  const [vehicleReady, setVehicleReady] = useState(false);
  const [checkingVehicles, setCheckingVehicles] = useState(false);
  const [stationReady, setStationReady] = useState(false);
  const [checking, setChecking] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [revision, setRevision] = useState(0);
  const [draft, setDraft] = useState<Draft>({ step: 'connector', connectorId: null, vehicleId: null, notice: null });

  useFocusEffect(useCallback(() => {
    let active = AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
    let request: AbortController | null = null;
    setStationReady(false);

    async function load() {
      if (!active || request) return;
      const controller = new AbortController();
      request = controller;
      setChecking(true);
      const options = { signal: controller.signal };
      const [stationResult] = await Promise.allSettled([
        apiRequest<StationDetail>(`/driver/stations/${encodeURIComponent(stationId)}`, options),
      ]);
      if (request !== controller || controller.signal.aborted) return;
      request = null;
      setChecking(false);
      const freshStation = stationResult.status === 'fulfilled' ? stationResult.value : undefined;
      if (freshStation) {
        setStation(freshStation);
        setUpdatedAt(Date.now());
      }
      setStationError(!freshStation);
      setStationReady(!!freshStation);
      setDraft(previous => reconcileDraft(previous, freshStation));
    }

    void load();
    const timer = setInterval(() => void load(), 30_000);
    const subscription = AppState.addEventListener('change', state => {
      const foreground = state === 'active';
      if (foreground === active) return;
      active = foreground;
      setStationReady(false);
      if (foreground) void load();
      else {
        request?.abort();
        request = null;
        setChecking(false);
      }
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
      request?.abort();
      request = null;
      setStationReady(false);
    };
  }, [stationId, revision]));

  const vehicleStepActive = draft.step !== 'connector';
  useFocusEffect(useCallback(() => {
    if (!vehicleStepActive) return;
    let active = AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
    let request: AbortController | null = null;
    setVehicleReady(false);

    async function load() {
      if (!active || request) return;
      const controller = new AbortController();
      request = controller;
      setCheckingVehicles(true);
      try {
        const fresh = await loadChargingVehicles(driverType, controller.signal);
        if (request !== controller || controller.signal.aborted) return;
        setVehicles(fresh);
        setVehicleError(false);
        setVehicleReady(true);
        setDraft(previous => reconcileDraft(previous, undefined, fresh.filter(item => canSelectVehicle(item, driverType))));
      } catch {
        if (request !== controller || controller.signal.aborted) return;
        setVehicleReady(false);
        setVehicleError(true);
      } finally {
        if (request === controller) {
          request = null;
          setCheckingVehicles(false);
        }
      }
    }
    void load();
    const timer = setInterval(() => void load(), 30_000);
    const subscription = AppState.addEventListener('change', state => {
      const foreground = state === 'active';
      if (foreground === active) return;
      active = foreground;
      setVehicleReady(false);
      if (foreground) void load();
      else {
        request?.abort();
        request = null;
        setCheckingVehicles(false);
      }
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
      request?.abort();
      request = null;
      setVehicleReady(false);
      setCheckingVehicles(false);
    };
  }, [vehicleStepActive, driverType, revision]));

  function back() {
    if (draft.step === 'connector') {
      close();
      return;
    }
    setDraft(previous => ({ ...previous, step: previous.step === 'review' ? 'vehicle' : 'connector' }));
  }

  const chosen = station?.connectors.find(connector => connector.id === draft.connectorId
    && selectionBlocker(connector) === null);
  const vehicle = vehicles?.find(item => item.id === draft.vehicleId && canSelectVehicle(item, driverType));
  const eligibleVehicleCount = vehicles?.filter(item => canSelectVehicle(item, driverType)).length ?? 0;
  const selectableCount = station?.connectors.filter(connector => selectionBlocker(connector) === null).length ?? 0;
  const chargerGroups = new Map<string, DetailConnector[]>();
  for (const connector of station?.connectors ?? []) {
    const group = chargerGroups.get(connector.charger_id);
    if (group) group.push(connector);
    else chargerGroups.set(connector.charger_id, [connector]);
  }

  return (
    <AppScreen
      header={<SharedHeader back={back} refresh={() => setRevision(value => value + 1)} />}
      scroll={false}
      edges={['top', 'left', 'right']}
      contentStyle={styles.screen}
    >
      <AppText variant="subtitle">{t('chargingSetup.title')}</AppText>
      <View style={styles.progress}>
        {steps.map((step, index) => (
          <View key={step} style={styles.progressStep}>
            <View style={[styles.progressBar, { backgroundColor: index <= steps.indexOf(draft.step) ? colors.primary : colors.border }]} />
            <AppText variant="caption" tone="muted">{t(`chargingSetup.${step}`)}</AppText>
          </View>
        ))}
      </View>
      {!station && stationError ? (
        <>
          <AppText tone="danger">{t('chargingSetup.loadError')}</AppText>
          <AppButton title={t('common.retry')} onPress={() => setRevision(value => value + 1)} />
        </>
      ) : !station ? <ActivityIndicator color={colors.primary} /> : (
        <>
          <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            <View style={styles.station}>
              <AppText variant="subtitle" style={styles.stationName}>{station.station_name}</AppText>
              <AppText tone="muted" variant="small">{[station.city, station.address_line].filter(Boolean).join(' · ')}</AppText>
            </View>
            {checking && <AppText variant="caption" tone="muted">{t('chargingSetup.refreshing')}</AppText>}
            {stationError && <AppText variant="small" tone="danger" accessibilityLiveRegion="polite">{t('chargingSetup.refreshError')}</AppText>}
            {draft.notice && <AppText accessibilityLiveRegion="polite" tone="danger">{t(`chargingSetup.${draft.notice}`)}</AppText>}
            {draft.step === 'connector' && (
              <>
                <AppText variant="subtitle">{t('chargingSetup.selectConnector')}</AppText>
                <View style={styles.availabilitySummary}>
                  <AppText variant="small" tone="muted">{selectableCount}/{station.connectors.length} {t('chargingSetup.selectable')}</AppText>
                  {updatedAt !== null && <AppText variant="caption" tone="muted">{t('chargingSetup.updated')} {new Date(updatedAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}</AppText>}
                </View>
                {selectableCount === 0 && station.connectors.length > 0 && (
                  <AppText variant="small" tone="muted" style={[styles.empty, { backgroundColor: colors.surface }]}>
                    {t(station.connectors.every(connector => connectorStatus(connector) === 'offline') ? 'chargingSetup.offlineExplanation' : 'chargingSetup.noSelectableConnectors')}
                  </AppText>
                )}
                {Array.from(chargerGroups, ([chargerId, connectors]) => (
                  <View key={chargerId} style={styles.connectorGroup}>
                    <AppText variant="subtitle" style={styles.groupTitle}>{connectors[0].charger_code}</AppText>
                    {connectors.map(connector => <ConnectorCard key={connector.id} connector={connector}
                      selected={chosen?.id === connector.id && stationReady} ready={stationReady}
                      onPress={() => setDraft(previous => ({ ...previous, connectorId: connector.id, notice: null }))} />)}
                  </View>
                ))}
                {!station.connectors.length && <AppText>{t('chargingSetup.noConnectors')}</AppText>}
              </>
            )}
            {draft.step === 'vehicle' && (
              <>
                <View style={styles.availabilitySummary}>
                  <AppText variant="subtitle">{t('chargingSetup.selectVehicle')}</AppText>
                  {driverType === 'individual' && <AppButton title={t('chargingSetup.addVehicle')} variant="outline" onPress={() => router.navigate({pathname:'/profile',params:{vehicleAction:'addCharging'}})} />}
                </View>
                {checkingVehicles && <AppText variant="caption" tone="muted">{t('chargingSetup.checkingVehicles')}</AppText>}
                {vehicleError && <><AppText tone="danger">{t('chargingSetup.vehicleLoadError')}</AppText><AppButton title={t('common.retry')} onPress={() => setRevision(value => value + 1)} /></>}
                {!vehicles && !vehicleError && <ActivityIndicator color={colors.primary} />}
                <View style={styles.group}>
                  {vehicles?.map(item => (
                    <Choice key={item.id}
                      title={item.plate_number}
                      subtitle={[item.brand, item.model].filter(Boolean).join(' ') || t(item.owner_type === 'fleet' ? 'chargingSetup.fleetVehicle' : 'chargingSetup.personalVehicle')} selected={vehicle?.id === item.id} disabled={!vehicleReady || !canSelectVehicle(item, driverType)}
                      onPress={() => setDraft(previous => ({ ...previous, vehicleId: item.id, notice: null }))}
                    >
                      <AppText variant="caption" tone="muted">{t(item.owner_type === 'fleet' ? 'chargingSetup.fleetVehicle' : 'chargingSetup.personalVehicle')}</AppText>
                      <AppText variant="small" tone={canSelectVehicle(item, driverType) ? 'success' : 'muted'}>{t(canSelectVehicle(item, driverType) ? 'chargingSetup.vehicleEligible' : item.selection_blocker === 'active_session' ? 'chargingSetup.vehicleBusy' : item.selection_blocker === 'reservation' ? 'chargingSetup.vehicleReserved' : 'chargingSetup.vehicleUnavailable')}</AppText>
                    </Choice>
                  ))}
                </View>
                {vehicles && eligibleVehicleCount === 0 && vehicleReady && <AppText>{t(driverType === 'fleet' ? 'chargingSetup.noFleetVehicles' : vehicles.length === 0 ? 'chargingSetup.noPersonalVehicles' : 'chargingSetup.noVehicles')}</AppText>}
              </>
            )}
            {draft.step === 'review' && chosen && vehicle && (
              <View style={[styles.review, { backgroundColor: colors.surface }]}>
                <AppText variant="subtitle">{t('chargingSetup.reviewSelection')}</AppText>
                <AppText>{chosen.charger_code} · EVSE {chosen.evse_number} · #{chosen.connector_number}</AppText>
                <AppText>{chosen.connector_type} · {chosen.power === null ? '—' : Number(chosen.power)} kW</AppText>
                <AppText tone="success">{t(`status.${connectorStatus(chosen)}`)}</AppText>
                <AppText variant="title">{chosen.price_per_kwh} MMK/kWh</AppText>
                <AppText>{[vehicle.brand, vehicle.model, vehicle.plate_number].filter(Boolean).join(' · ')}</AppText>
                <AppText variant="small" tone="muted">{t(vehicle.owner_type === 'fleet' ? 'chargingSetup.fleetVehicle' : 'chargingSetup.personalVehicle')}</AppText>
                <AppText tone="muted" variant="small">{t('chargingSetup.selectionOnly')}</AppText>
              </View>
            )}
          </ScrollView>
          <View style={styles.footer}>
            {draft.step === 'connector' && (
              <AppButton title={t('common.continue')} disabled={!chosen || !stationReady} style={styles.action}
                onPress={() => setDraft(previous => ({ ...previous, step: 'vehicle' }))} />
            )}
            {draft.step === 'vehicle' && (
              <AppButton title={t('chargingSetup.reviewSelection')} disabled={!chosen || !vehicle || !stationReady || !vehicleReady || checkingVehicles} style={styles.action}
                onPress={() => setDraft(previous => ({ ...previous, step: 'review' }))} />
            )}
            {draft.step === 'review' && (
              <AppButton title={t('chargingSetup.backToStations')} onPress={close} style={styles.action} />
            )}
          </View>
        </>
      )}
    </AppScreen>
  );
}

function ConnectorCard({ connector, selected, ready, onPress }: {
  connector: DetailConnector;
  selected: boolean;
  ready: boolean;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  const status = connectorStatus(connector);
  const blocker = selectionBlocker(connector);
  const disabled = !ready || blocker !== null;
  const tariff = hasTariff(connector) ? `${connector.price_per_kwh} MMK/kWh` : t('chargingSetup.tariffUnknown');
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress}
      style={[styles.connectorCard, { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primarySoft : colors.surface }]}>
      <View accessible={false} style={[styles.connectorIcon, { backgroundColor: colors.surfaceSecondary }]}>
        <View style={[styles.chargerIcon, { borderColor: colors.textMuted }]}>
          <AppText variant="small" style={{ color: colors.primary, fontWeight: '700' }}>ϟ</AppText>
        </View>
      </View>
      <View style={styles.choiceLabels}>
        <View style={styles.cardTitleRow}>
          <AppText style={styles.choiceTitle}>{connector.connector_type} · #{connector.connector_number}</AppText>
          <AppText variant="small" tone={status === 'available' ? 'success' : 'muted'}>{t(`status.${status}`)}</AppText>
        </View>
        <AppText variant="small" tone="muted">EVSE {connector.evse_number ?? '—'} · {connector.power === null ? '—' : Number(connector.power)} kW</AppText>
        <AppText variant="small">{tariff}</AppText>
        {blocker && <AppText variant="caption" tone="muted">{t(`chargingSetup.blocker.${blocker}`)}</AppText>}
      </View>
      {!disabled && <View style={[styles.indicator, { borderColor: selected ? colors.primary : colors.border }]}>
        {selected && <View style={[styles.indicatorFill, { backgroundColor: colors.primary }]} />}
      </View>}
    </Pressable>
  );
}

function Choice({ title, subtitle, selected, disabled = false, onPress, children }: {
  title: string;
  subtitle: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
  children?: ReactNode;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress}
      style={[styles.choice, { borderColor: colors.border, backgroundColor: selected ? colors.primarySoft : colors.surface }]}>
      <View style={styles.choiceLabels}>
        <AppText style={styles.choiceTitle}>{title}</AppText>
        <AppText variant="small" tone="muted">{subtitle}</AppText>
        {children}
      </View>
      <View style={[styles.indicator, { borderColor: selected ? colors.primary : colors.border }]}>
        {selected && <View style={[styles.indicatorFill, { backgroundColor: colors.primary }]} />}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, gap: 12, maxWidth: 440 },
  progress: { flexDirection: 'row', gap: 6 },
  progressStep: { flex: 1, gap: 4 },
  progressBar: { height: 4, borderRadius: 2 },
  scroll: { flex: 1 },
  content: { gap: 10, paddingBottom: 12 },
  station: { gap: 4 },
  stationName: { fontSize: 20, lineHeight: 26, fontWeight: '700' },
  empty: { padding: 12, borderRadius: 12 },
  availabilitySummary: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 4 },
  connectorGroup: { gap: 8 },
  connectorCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, minHeight: 82, borderRadius: 12, borderWidth: 1 },
  connectorIcon: { width: 42, height: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  chargerIcon: { width: 21, height: 29, borderWidth: 2, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  cardTitleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 6 },
  group: { borderRadius: 16, overflow: 'hidden' },
  groupTitle: { paddingHorizontal: 12, paddingVertical: 10 },
  review: { padding: 16, borderRadius: 20, gap: 12 },
  footer: { paddingBottom: 8 },
  action: { minHeight: 52, borderRadius: 28 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10,
    paddingHorizontal: 12, minHeight: 60, borderBottomWidth: 1 },
  choiceLabels: { flex: 1, gap: 4 },
  choiceTitle: { fontWeight: '600' },
  indicator: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  indicatorFill: { width: 12, height: 12, borderRadius: 6 },
});
