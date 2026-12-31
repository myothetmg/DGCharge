require('reflect-metadata');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { DriverHomeController } = require('../dist/modules/driver-home/driver-home');

test('station detail exposes operational status and selection blockers separately', async () => {
  const cases = [
    ['available', 'available', true, 'available', null],
    ['available', 'no_rate', false, 'available', 'tariff_unavailable'],
    ['available', 'evse_busy', false, 'available', 'evse_busy'],
    ['available', 'evse_reserved', false, 'available', 'evse_reserved'],
    ['preparing', 'preparing', false, 'preparing', 'unavailable'],
    ['charging', 'session_active', false, 'charging', 'connector_busy'],
    ['finishing', 'finishing', false, 'finishing', 'unavailable'],
    ['reserved', 'reserved', false, 'reserved', 'reserved'],
    ['suspended_ev', 'suspended_ev', false, 'suspended', 'unavailable'],
    ['suspended_evse', 'suspended_evse', false, 'suspended', 'unavailable'],
    ['occupied', 'occupied', false, 'occupied', 'unavailable'],
    ['offline', 'offline', false, 'offline', 'unavailable'],
    ['faulted', 'faulted', false, 'faulted', 'unavailable'],
    ['maintenance', 'maintenance', false, 'maintenance', 'unavailable'],
    ['unknown', 'mapping_missing', false, 'unknown', 'mapping_unavailable'],
    [null, null, true, 'available', null],
    [null, null, false, 'unavailable', 'unavailable'],
    [null, null, null, 'unknown', 'status_unknown'],
  ];
  const station = { id: 'station', station_name: 'Station' };
  const fixtureRows = cases.map(([current_status, effective_status, is_available], index) => ({
    id: `connector-${index}`,
    charger_id: 'charger',
    charger_power: '50.000',
    evse_id: effective_status === 'mapping_missing' ? null : 'evse',
    current_status,
    effective_status,
    is_available,
    tariff_id: effective_status === 'no_rate' ? null : 'tariff',
    price_per_kwh: effective_status === 'no_rate' ? null : '750',
    currency_code: effective_status === 'no_rate' ? null : 'MMK',
  }));
  const queries = [];
  let authenticated = false;
  const controller = new DriverHomeController({
    transaction: work => {
      assert.equal(authenticated, true);
      return work({ query: async (sql, args) => {
        queries.push({ sql, args });
        if (/FROM public\.stations/.test(sql)) return { rows: [station] };
        if (/has_function_privilege/.test(sql)) return { rows: [{ can_resolve: true }] };
        if (/dg_resolve_connector_availability/.test(sql)) return { rows: fixtureRows };
        return { rows: [] };
      } });
    },
  }, {
    profile: async authorization => {
      assert.equal(authorization, 'Bearer test-driver');
      authenticated = true;
    },
  });

  const result = await controller.stationDetail('Bearer test-driver', station.id);

  assert.match(queries[0].sql, /READ ONLY/);
  assert.deepEqual(queries[3].args, [station.id]);
  assert.equal(result.id, station.id);
  assert.deepEqual(result.connectors, cases.map(([, , , operational_status, selection_blocker], index) => {
    const { current_status, effective_status, ...publicFields } = fixtureRows[index];
    return { ...publicFields, operational_status, selection_blocker };
  }));
});

test('station detail fails closed when the shared resolver is unavailable', async () => {
  const station = { id: 'station' };
  const controller = new DriverHomeController({
    transaction: work => work({ query: async sql => {
      if (/SET TRANSACTION/.test(sql)) return { rows: [] };
      if (/FROM public\.stations/.test(sql)) return { rows: [station] };
      if (/has_function_privilege/.test(sql)) return { rows: [{ can_resolve: null }] };
      assert.match(sql, /NULL::boolean AS is_available/);
      assert.doesNotMatch(sql, /dg_resolve_connector_availability/);
      return { rows: [{ id: 'connector', current_status: null, effective_status: null,
        is_available: null, price_per_kwh: null, currency_code: null, tariff_id: null }] };
    } }),
  }, { profile: async () => {} });
  const result = await controller.stationDetail('Bearer test-driver', station.id);
  assert.deepEqual(result.connectors, [{ id: 'connector', is_available: null,
    price_per_kwh: null, currency_code: null, tariff_id: null,
    operational_status: 'unknown', selection_blocker: 'status_unknown' }]);
});
