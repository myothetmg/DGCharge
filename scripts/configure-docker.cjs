const { argon2Sync, randomBytes } = require('node:crypto');
const { writeFileSync } = require('node:fs');
const { resolve } = require('node:path');

const adminPassword = randomBytes(24).toString('base64url');
const salt = randomBytes(16);
const hash = argon2Sync('argon2id', {
  message: Buffer.from(adminPassword),
  nonce: salt,
  memory: 65536,
  passes: 3,
  parallelism: 1,
  tagLength: 32,
});
const base64 = (value) => value.toString('base64').replace(/=+$/, '');
const passwordHash = `$argon2id$v=19$m=65536,t=3,p=1$${base64(salt)}$${base64(hash)}`;

const env = {
  POSTGRES_PASSWORD: randomBytes(32).toString('base64url'),
  DB_PASSWORD: randomBytes(32).toString('base64url'),
  AUTH_DB_PASSWORD: randomBytes(32).toString('base64url'),
  OCPP_DB_PASSWORD: randomBytes(32).toString('base64url'),
  AUTH_JWT_SECRET: randomBytes(32).toString('hex'),
  IAM_SIGNING_KEY_HEX: randomBytes(32).toString('hex'),
  DGCHARGE_ADMIN_PASSWORD: adminPassword,
  DGCHARGE_ADMIN_HASH_B64: Buffer.from(passwordHash).toString('base64'),
};

const content = Object.entries(env).map(([key, value]) => `${key}=${value}`).join('\n');
writeFileSync(resolve(__dirname, '../.env.docker'), `${content}\n`, { flag: 'wx', mode: 0o600 });
