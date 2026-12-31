require('reflect-metadata');
const assert = require('node:assert/strict');
const test = require('node:test');
const { DriverHomeController } = require('../dist/modules/driver-home/driver-home');

const station = { id: 'f8379c45-3611-43bd-beac-ec4eb4b743f1', latitude: 16.7754, longitude: 96.1598 };

function controller(canResolve) {
  const connector = {
    id: '17bebd31-d1db-4636-ace4-f840edd5ecc2',
    is_available: canResolve ? true : null,
    price_per_kwh: canResolve ? '400' : null,
    currency_code: canResolve ? 'MMK' : null,
  };
  const db = {
    transaction: work => work({
      async query(sql, values) {
        if (sql.startsWith('SET TRANSACTION')) return {};
        if (sql.includes('FROM public.stations')) return { rows: [station] };
        if (sql.includes('has_function_privilege')) return { rows: [{ can_resolve: canResolve }] };
        assert.match(sql, /FROM public.chargers/);
        if (canResolve) {
          assert.match(sql, /LEFT JOIN LATERAL public\.dg_resolve_connector_availability/);
        } else {
          assert.doesNotMatch(sql, /dg_resolve_connector_availability/);
          assert.match(sql, /NULL::boolean AS is_available/);
        }
        const discovery = Array.isArray(values[0]);
        assert.deepEqual(values, discovery ? [[station.id]] : [station.id]);
        return { rows: [discovery ? { station_id: station.id, ...connector } : connector] };
      },
    }),
  };
  const auth = { profile: async header => assert.equal(header, 'Bearer test-session') };
  return { api: new DriverHomeController(db, auth), connector };
}

test('driver station discovery and detail work without the availability resolver', async () => {
  const { api, connector } = controller(null);
  assert.deepEqual(await api.discover('Bearer test-session'), [{ ...station, connectors: [connector] }]);
  assert.deepEqual(await api.stationDetail('Bearer test-session', station.id), { ...station, connectors: [connector] });
});

test('driver station discovery uses live availability when the resolver is available', async () => {
  const { api, connector } = controller(true);
  assert.deepEqual(await api.discover('Bearer test-session'), [{ ...station, connectors: [connector] }]);
});
