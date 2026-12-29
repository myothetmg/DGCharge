const {test}=require('node:test');const assert=require('node:assert/strict');const {ledgerArgs,LedgerService}=require('../dist/modules/wallets/ledger');
const id='00000000-0000-4000-8000-000000000001';const r={wallet_id:id,direction:'credit',amount:'1000',reference_type:'topup',reference_id:id,idempotency_key:'rc72-test-key-0001',actor_id:id};
test('ledger exact bigint string',()=>assert.equal(ledgerArgs({...r,amount:'9223372036854775807'})[2],'9223372036854775807'));
test('ledger rejects invalid amounts',()=>{for(const amount of ['0','-1','1.2','01','9223372036854775808',1000])assert.throws(()=>ledgerArgs({...r,amount}));});
test('ledger rejects invalid identity',()=>assert.throws(()=>ledgerArgs({...r,actor_id:'bad'})));
test('ledger rejects invalid key',()=>assert.throws(()=>ledgerArgs({...r,idempotency_key:'short'})));
test('ledger rejects invalid direction',()=>assert.throws(()=>ledgerArgs({...r,direction:'transfer'})));
test('direct ledger posting denied even with a supplied transaction',async()=>{
 const service=new LedgerService({withClient:()=>assert.fail('must not post')});
 const client={query:()=>assert.fail('must not issue SQL')};
 await assert.rejects(service.post(r,client),e=>e.getStatus()===403);
});
test('direct ledger posting denied before accessing database',async()=>{
 await assert.rejects(new LedgerService({withClient:async()=>{throw {code:'23505'}}}).post(r),e=>e.getStatus()===403);
});


const {
  ledgerPagination,
  LedgerHistoryController
} = require('../dist/modules/wallets/ledger');

const {
  PaginatedResponse,
  ResponseEnvelope
} = require('../dist/core/http');

const { of, lastValueFrom } = require('rxjs');

test('H06 pagination defaults', () => {
  assert.deepEqual(
    ledgerPagination(),
    { page: 1, limit: 20, offset: 0 }
  );
});

test('H06 pagination offset', () => {
  assert.deepEqual(
    ledgerPagination('3', '5'),
    { page: 3, limit: 5, offset: 10 }
  );
});

test('H06 invalid pagination rejected', () => {

  const invalid = [
    ['0', '20'],
    ['-1', '20'],
    ['1.5', '20'],
    ['01', '20'],
    ['1000000', '20'],
    ['1', '0'],
    ['1', '101'],
    ['1', '1.5'],
    [['1'], '20'],
    ['1', ['20']],
    [null, '20'],
    ['1', {}],
    [1, '20'],
    [' 1', '20']
  ];

  for (const [page, limit] of invalid) {
    assert.throws(
      () => ledgerPagination(page, limit),
      error => error.getStatus() === 400
    );
  }
});

test('H06 pagination metadata', () => {

  const result = new PaginatedResponse(
    [{ id }],
    2,
    3,
    10
  );

  assert.deepEqual(result.data, [{ id }]);

  assert.deepEqual(result.meta, {
    page: 2,
    limit: 3,
    total: 10,
    total_pages: 4
  });
});

test('H06 empty pagination metadata', () => {

  const result = new PaginatedResponse(
    [],
    1,
    20,
    0
  );

  assert.deepEqual(result.data, []);

  assert.deepEqual(result.meta, {
    page: 1,
    limit: 20,
    total: 0,
    total_pages: 0
  });
});

test('H06 unsafe pagination count rejected', () => {

  assert.throws(() =>
    new PaginatedResponse(
      [],
      1,
      20,
      Number.MAX_SAFE_INTEGER + 1
    )
  );
});

function envelopeContext(statusCode = 200) {

  return {
    switchToHttp: () => ({
      getRequest: () => ({
        requestId: 'rc72-h06-test'
      }),
      getResponse: () => ({
        statusCode
      })
    })
  };
}

test('H06 paginated response envelope', async () => {

  const response = new ResponseEnvelope();

  const result = await lastValueFrom(
    response.intercept(
      envelopeContext(),
      {
        handle: () => of(
          new PaginatedResponse(
            [{ id }],
            1,
            20,
            1
          )
        )
      }
    )
  );

  assert.deepEqual(result, {
    success: true,
    data: [{ id }],
    meta: {
      page: 1,
      limit: 20,
      total: 1,
      total_pages: 1
    },
    error: null,
    request_id: 'rc72-h06-test'
  });
});

test('H06 legacy response compatibility', async () => {

  const legacy = {
    items: [{ id }],
    page: 1,
    limit: 20,
    total: 1,
    total_pages: 1
  };

  const result = await lastValueFrom(
    new ResponseEnvelope().intercept(
      envelopeContext(),
      { handle: () => of(legacy) }
    )
  );

  assert.deepEqual(result.data, legacy);
  assert.equal(result.meta, null);
  assert.equal(result.success, true);
});

test('H06 normal response compatibility', async () => {

  const result = await lastValueFrom(
    new ResponseEnvelope().intercept(
      envelopeContext(),
      { handle: () => of({ id }) }
    )
  );

  assert.deepEqual(result.data, { id });
  assert.equal(result.meta, null);
});

test('H06 HTTP 204 compatibility', async () => {

  const result = await lastValueFrom(
    new ResponseEnvelope().intercept(
      envelopeContext(204),
      { handle: () => of(null) }
    )
  );

  assert.equal(result, undefined);
});

test('H06 ledger history ordering and UTC', async () => {

  const queries = [];

  const client = {
    query: async (sql, args) => {

      queries.push({ sql, args });

      if (sql.startsWith('SET TRANSACTION')) {
        return { rows: [] };
      }

      if (sql.includes('FROM public.wallets')) {
        return { rowCount: 1, rows: [{ id }] };
      }

      if (sql.includes('count(*)')) {
        return { rows: [{ total: '10' }] };
      }

      return {
        rows: [{
          id,
          posting_sequence: '10',
          direction: 'credit',
          amount: '5000',
          balance_before: '20000',
          balance_after: '25000',
          created_at: new Date(
            '2026-12-24T16:00:00+06:30'
          )
        }]
      };
    }
  };

  const controller = new LedgerHistoryController({
    transaction: async work => work(client)
  });

  const result = await controller.list(
    {
      identity: {
        id,
        roles: ['root_admin'], account_type:'application_user'
      }
    },
    id,
    '1',
    '1'
  );

  assert.ok(result instanceof PaginatedResponse);

  assert.equal(
    result.data[0].posting_sequence,
    '10'
  );

  assert.equal(
    result.data[0].amount,
    '5000'
  );

  assert.equal(
    result.data[0].created_at,
    '2026-12-24T09:30:00.000Z'
  );

  assert.deepEqual(result.meta, {
    page: 1,
    limit: 1,
    total: 10,
    total_pages: 10
  });

  assert.match(
    queries[0].sql,
    /REPEATABLE READ READ ONLY/
  );

  assert.match(
    queries[3].sql,
    /ORDER BY wt\.posting_sequence DESC, wt\.id DESC/
  );

  assert.deepEqual(
    queries[3].args,
    [id, 1, 0]
  );
});

test('H06 ledger history missing wallet', async () => {

  const client = {
    query: async sql => {

      if (sql.startsWith('SET TRANSACTION')) {
        return { rows: [] };
      }

      return { rowCount: 0, rows: [] };
    }
  };

  const controller = new LedgerHistoryController({
    transaction: async work => work(client)
  });

  await assert.rejects(
    controller.list(
      {
        identity: {
          id,
          roles: ['root_admin'], account_type:'application_user'
        }
      },
      id
    ),
    error => error.getStatus() === 404
  );
});
