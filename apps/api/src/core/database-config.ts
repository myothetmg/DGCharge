import { PoolConfig } from 'pg';

const remoteRole = (auth: boolean) => auth ? 'dgcharge_auth_login' : 'dgcharge_app';

export function databaseConfig(auth = false): PoolConfig {
  const env = process.env;
  if (env.DGCHARGE_DB_MODE === 'supabase') {
    const prefix = auth ? 'AUTH_DB_' : 'DB_';
    const project = env.SUPABASE_PROJECT_REF ?? '';
    const host = env[`${prefix}HOST`];
    const port = Number(env[`${prefix}PORT`]);
    const user = env[`${prefix}USER`];
    const password = env[`${prefix}PASSWORD`];
    const certificate = Buffer.from(env.DB_SSL_CA_BASE64 ?? '', 'base64').toString('utf8');
    if (!/^[a-z0-9]{20}$/.test(project) || !host || !/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(host)
      || ![5432, 6543].includes(port) || env[`${prefix}NAME`] !== 'postgres'
      || user !== `${remoteRole(auth)}.${project}` || !password || !certificate.includes('-----BEGIN CERTIFICATE-----')) {
      throw new Error('Secure Supabase database configuration required');
    }
    return {
      host, port, user, password, database: 'postgres',
      ssl: { ca: certificate, rejectUnauthorized: true },
      max: auth ? 1 : 2, connectionTimeoutMillis: 10000, idleTimeoutMillis: 10000, query_timeout: 15000,
      application_name: auth ? 'dgcharge-auth' : 'dgcharge-api'
    };
  }
  if (env.DGCHARGE_DB_MODE && env.DGCHARGE_DB_MODE !== 'local') throw new Error('Unsupported database configuration');
  if (auth) {
    const password = env.AUTH_DB_PASSWORD;
    const host = env.AUTH_DB_HOST;
    if (!password || (host !== '127.0.0.1' && !(host === 'db' && env.DB_HOST === 'db')) || env.AUTH_DB_PORT !== '5432'
      || env.AUTH_DB_NAME !== 'dgcharge' || env.AUTH_DB_USER !== 'dgcharge_auth_login') {
      throw new Error('Auth database configuration required');
    }
    return { host, port: 5432, database: 'dgcharge', user: 'dgcharge_auth_login', password,
      max: 4, connectionTimeoutMillis: 3000, statement_timeout: 5000, application_name: 'dgcharge-auth' };
  }
  return { host: env.DB_HOST ?? '127.0.0.1', port: Number(env.DB_PORT ?? 5432),
    database: env.DB_NAME ?? 'dgcharge', user: env.DB_USER ?? 'dgcharge_app', password: env.DB_PASSWORD,
    max: 10, connectionTimeoutMillis: 3000, statement_timeout: 5000, application_name: 'dgcharge-api' };
}
