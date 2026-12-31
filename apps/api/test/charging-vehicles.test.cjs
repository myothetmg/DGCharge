require('reflect-metadata');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { VehicleService } = require('../dist/modules/fleets/vehicles');

const active = { id: 'vehicle', plate_number: 'TEST-1', owner_type: 'individual_driver', status: 'active', has_active_session: false, has_reservation: false };

function fixture({ fleet = false, memberships = [{ driver_id: 'driver', fleet_id: 'fleet' }] } = {}) {
  const queries = [];
  const service = new VehicleService({ transaction: work => work({ query: async (sql, args) => {
    queries.push({ sql, args });
    if (sql.startsWith('SET TRANSACTION')) return { rows: [] };
    if (sql.includes('FROM drivers d JOIN users')) return { rowCount: 1, rows: [{ id: 'driver' }] };
    if (sql.includes('SELECT DISTINCT d.id')) return { rows: memberships };
    if (sql.includes('count(*)::int AS total')) return { rows: [{ total: 3 }] };
    const owner = fleet ? 'fleet' : 'individual_driver';
    return { rows: [{ ...active, owner_type: owner },
      { ...active, id: 'busy', owner_type: owner, has_active_session: true },
      { ...active, id: 'reserved', owner_type: owner, has_reservation: true }] };
  } }) });
  return { service, queries };
}

test('personal charging vehicles are owner-scoped with conflict flags and pagination', async () => {
  const { service, queries } = fixture();
  const result = await service.list({ id: 'user', account_type: 'driver', roles: ['individual_driver'] }, { charging_setup: 'true', page: 1, limit: 3 }, true);
  assert.match(queries[0].sql, /READ ONLY/);
  assert.match(queries[3].sql, /v.owner_type='individual_driver' AND v.owner_driver_id=\$1/);
  assert.match(queries[3].sql, /v.status='active'/);
  assert.deepEqual(queries[3].args, ['driver', 3, 0]);
  assert.deepEqual(result.items.map(v => [v.eligible, v.selection_blocker]), [[true, null], [false, 'active_session'], [false, 'reservation']]);
  assert.equal(result.total_pages, 1);
});

test('fleet charging vehicles require current membership and assignment in the same fleet', async () => {
  const { service, queries } = fixture({ fleet: true });
  const result = await service.list({ id: 'user', account_type: 'driver', roles: ['fleet_driver'] }, { charging_setup: 'true' }, true);
  assert.match(queries[1].sql, /f.status='active'/);
  assert.match(queries[3].sql, /v.owner_type='fleet' AND v.owner_fleet_id=\$2/);
  assert.match(queries[3].sql, /a.driver_id=\$1/);
  assert.deepEqual(queries[3].args, ['driver', 'fleet', 20, 0]);
  assert.equal(result.items.every(v => v.owner_type === 'fleet'), true);
});

test('missing or ambiguous fleet membership returns no vehicles', async () => {
  for (const memberships of [[], [{ driver_id: 'd', fleet_id: 'f1' }, { driver_id: 'd', fleet_id: 'f2' }]]) {
    const { service, queries } = fixture({ fleet: true, memberships });
    const result = await service.list({ id: 'user', account_type: 'driver', roles: ['fleet_driver'] }, { charging_setup: 'true' }, true);
    assert.deepEqual(result.items, []);
    assert.equal(queries.length, 2);
  }
});

test('a staff identity cannot request driver charging vehicles', async () => {
  const { service } = fixture();
  await assert.rejects(service.list({ id: 'staff', account_type: 'staff', roles: ['fleet_manager'] }, { charging_setup: 'true' }, true), { status: 403 });
});
