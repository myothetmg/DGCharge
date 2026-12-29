process.env.NODE_ENV='test';
process.env.AUTH_JWT_SECRET=require('node:crypto').randomBytes(32).toString('hex');
require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../dist/app.module');
const { requestTracking } = require('../dist/core/http');
const { Database } = require('../dist/core/database');
test('health, database health and error envelope', async () => {
  const app = await NestFactory.create(AppModule, { logger: ['error','warn'], abortOnError:false });
  try {
    app.use(requestTracking); app.setGlobalPrefix('api/v1');
    app.get(Database).query = async () => ({rows:[{name:process.env.DB_NAME ?? 'dgcharge',schema_ready:true}]});
    await app.listen(0, '127.0.0.1'); const base = await app.getUrl();
    for (const path of ['health','health/database','missing']) {
      const response = await fetch(`${base}/api/v1/${path}`); const body = await response.json();
      assert.equal(response.status,path==='missing'?404:200); assert.equal(body.success,path!=='missing');
      assert.ok(body.request_id); assert.equal(body.request_id,response.headers.get('x-request-id'));
    }
    app.get(Database).query = async () => {throw new Error('secret');};
    const response = await fetch(`${base}/api/v1/health/database`); assert.equal(response.status,503); assert.ok(!(await response.text()).includes('secret'));
  } finally { await app.close(); }
});
