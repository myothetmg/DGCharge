const {test}=require('node:test');const assert=require('node:assert/strict');const {historyFilter}=require('../dist/imports/import-history');
const root={id:'root',roles:['root_admin']};const manager={id:'manager',roles:['fleet_manager']};
test('root global history',()=>assert.equal(historyFilter(root,{}).where,''));
test('manager history requires current assignment',()=>{const f=historyFilter(manager,{});assert.match(f.where,/revoked_at IS NULL/);assert.deepEqual(f.values,['manager']);});
test('invalid pagination rejected',()=>assert.throws(()=>historyFilter(root,{limit:'101'})));
test('unrecognized role rejected',()=>assert.throws(()=>historyFilter({roles:['driver']},{})));
test('unknown filter rejected',()=>assert.throws(()=>historyFilter(root,{secret:'x'})));
