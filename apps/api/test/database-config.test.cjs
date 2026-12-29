const { test } = require('node:test');
const assert = require('node:assert/strict');
const { databaseConfig } = require('../dist/core/database-config');

test('Supabase uses separate restricted pooler identities and verified TLS', () => {
  const previous = process.env;
  process.env = {
    DGCHARGE_DB_MODE: 'supabase',
    SUPABASE_PROJECT_REF: 'abcdefghijklmnopqrst',
    DB_HOST: 'aws-1-eu-west-1.pooler.supabase.com', DB_PORT: '6543', DB_NAME: 'postgres',
    DB_USER: 'dgcharge_app.abcdefghijklmnopqrst', DB_PASSWORD: 'example-app',
    AUTH_DB_HOST: 'aws-1-eu-west-1.pooler.supabase.com', AUTH_DB_PORT: '6543', AUTH_DB_NAME: 'postgres',
    AUTH_DB_USER: 'dgcharge_auth_login.abcdefghijklmnopqrst', AUTH_DB_PASSWORD: 'example-auth',
    DB_SSL_CA_BASE64: Buffer.from('-----BEGIN CERTIFICATE-----\nexample\n-----END CERTIFICATE-----').toString('base64')
  };
  try {
    const app = databaseConfig();
    const auth = databaseConfig(true);
    assert.equal(app.ssl.rejectUnauthorized, true);
    assert.equal(app.port, 6543);
    assert.equal(auth.database, 'postgres');
    assert.notEqual(app.user, auth.user);
    assert.notEqual(app.password, auth.password);
    process.env.AUTH_DB_USER = process.env.DB_USER;
    assert.throws(() => databaseConfig(true), /Secure Supabase/);
    delete process.env.DB_SSL_CA_BASE64;
    assert.throws(() => databaseConfig(), /Secure Supabase/);
  } finally { process.env = previous; }
});
