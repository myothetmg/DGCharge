const { randomBytes, randomUUID, createHash, createHmac, pbkdf2Sync } = require('node:crypto');
const { readFileSync, writeFileSync, existsSync, mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
const { Client } = require('pg');
const argon2 = require('argon2');

const directory = resolve(__dirname, '../tmp/supabase');
const credentialsFile = resolve(directory, 'demo-credentials.json');
const runtimeFile = resolve(directory, 'demo-runtime.env');
const loginFile = resolve(directory, 'demo-login.txt');
const project = 'yjcweccxqyoqetwwztdv';
const host = 'aws-1-eu-west-1.pooler.supabase.com';
const frontendOrigin = 'https://dgcharge-demo.vercel.app';
const email = 'demo-admin@dgcharge.example';

function credentials() {
  mkdirSync(directory, { recursive: true });
  if (existsSync(credentialsFile)) return JSON.parse(readFileSync(credentialsFile, 'utf8'));
  const password = () => randomBytes(32).toString('base64url');
  const secret = () => randomBytes(32).toString('hex');
  const result = {
    project, adminId: randomUUID(), demoPassword: password(), appPassword: password(),
    authPassword: password(), jwtSecret: secret(), signingKey: secret(), otpSecret: secret()
  };
  writeFileSync(credentialsFile, JSON.stringify(result, null, 2), { mode: 0o600, flag: 'wx' });
  return result;
}

function writeEnvironment(values, certificate) {
  if (values.project !== project) throw new Error('Credential project mismatch');
  const env = {
    NODE_ENV: 'production', DGCHARGE_DB_MODE: 'supabase', SUPABASE_PROJECT_REF: project,
    DB_HOST: host, DB_PORT: '6543', DB_NAME: 'postgres', DB_USER: `dgcharge_app.${project}`,
    DB_PASSWORD: values.appPassword, AUTH_DB_HOST: host, AUTH_DB_PORT: '6543', AUTH_DB_NAME: 'postgres',
    AUTH_DB_USER: `dgcharge_auth_login.${project}`, AUTH_DB_PASSWORD: values.authPassword,
    DB_SSL_CA_BASE64: Buffer.from(certificate).toString('base64'), AUTH_JWT_SECRET: values.jwtSecret,
    IAM_SIGNING_KEY_HEX: values.signingKey, DRIVER_OTP_SECRET: values.otpSecret,
    BROWSER_AUTH_ORIGINS: frontendOrigin
  };
  writeFileSync(runtimeFile, Object.entries(env).map(([name, value]) => `${name}=${value}`).join('\n') + '\n', { mode: 0o600 });
  writeFileSync(loginFile, `Email: ${email}\nPassword: ${values.demoPassword}\n`, { mode: 0o600 });
}

function scramVerifier(password) {
  const salt = randomBytes(16);
  const iterations = 4096;
  const salted = pbkdf2Sync(password, salt, iterations, 32, 'sha256');
  const clientKey = createHmac('sha256', salted).update('Client Key').digest();
  const storedKey = createHash('sha256').update(clientKey).digest('base64');
  const serverKey = createHmac('sha256', salted).update('Server Key').digest('base64');
  return `SCRAM-SHA-256$${iterations}:${salt.toString('base64')}$${storedKey}:${serverKey}`;
}

function client(role, password, ca, port) {
  return new Client({ host, port, database: 'postgres', user: `${role}.${project}`, password,
    ssl: { ca, rejectUnauthorized: true }, connectionTimeoutMillis: 15000, query_timeout: 20000 });
}

async function provision(admin, values) {
  await admin.query('BEGIN');
  try {
    const target = await admin.query("SELECT current_database() = 'postgres' AND current_user = 'postgres' AND to_regclass('public.users') IS NOT NULL AS ready");
    if (!target.rows[0]?.ready) throw new Error('Expected migrated Supabase database');
    await admin.query('SELECT pg_advisory_xact_lock(84320319)');
    const existing = await admin.query('SELECT id, email, password_hash FROM public.users');
    const key = await admin.query('SELECT encode(secret, $1) AS hex FROM dg_financial_private.signing_key', ['hex']);
    if (existing.rowCount === 0 && key.rowCount === 0) {
      const hash = await argon2.hash(values.demoPassword);
      await admin.query("INSERT INTO public.users(id,username,email,password_hash,status,email_verified_at) VALUES($1,'demo-admin',$2,$3,'active',now())",
        [values.adminId, email, hash]);
      // This is the same identity-attachment procedure used by DGCharge IAM.
      await admin.query("SELECT public.dg_v3_attach_iam($1,'application_user')", [values.adminId]);
      await admin.query("INSERT INTO public.user_profiles(user_id,full_name,account_type) VALUES($1,'Demo Administrator','application_user')", [values.adminId]);
      const role = await admin.query("INSERT INTO public.user_roles(user_id,role_id,assigned_by,assigned_at,account_type) SELECT $1,id,$1,now(),'application_user' FROM public.roles WHERE role_code='root_admin' AND status='active'", [values.adminId]);
      if (role.rowCount !== 1) throw new Error('Expected one active root administrator role');
      await admin.query('INSERT INTO dg_financial_private.signing_key(singleton,secret) VALUES(true,$1)', [Buffer.from(values.signingKey, 'hex')]);
      const appVerifier = scramVerifier(values.appPassword);
      const authVerifier = scramVerifier(values.authPassword);
      // Passwords are stored as SCRAM verifiers. Neither raw password is sent in DDL.
      await admin.query(`ALTER ROLE dgcharge_app LOGIN PASSWORD '${appVerifier}'`);
      await admin.query(`ALTER ROLE dgcharge_auth_login LOGIN PASSWORD '${authVerifier}'`);
      await admin.query("ALTER ROLE dgcharge_app SET statement_timeout TO '5s'");
      await admin.query("ALTER ROLE dgcharge_auth_login SET statement_timeout TO '5s'");
    } else if (existing.rowCount !== 1 || existing.rows[0].id !== values.adminId || existing.rows[0].email !== email
      || !await argon2.verify(existing.rows[0].password_hash, values.demoPassword) || key.rowCount !== 1 || key.rows[0].hex !== values.signingKey) {
      throw new Error('Existing demo credentials differ from this local credential bundle');
    }
    const login = await admin.query("SELECT public.dg_auth_eligible($1,'staff') AS eligible", [values.adminId]);
    if (!login.rows[0]?.eligible) throw new Error('Demo user is not eligible for staff login');
    await admin.query('COMMIT');
  } catch (error) {
    await admin.query('ROLLBACK').catch(() => {});
    throw error;
  }
}

async function verifyRole(role, password, ca, values) {
  const connection = client(role, password, ca, 6543);
  try {
    await connection.connect();
    await connection.query('BEGIN');
    const identity = await connection.query('SELECT session_user=$1 AND current_user=$1 AND current_database()=$2 AS ok', [role, 'postgres']);
    if (!identity.rows[0]?.ok) throw new Error(`Unexpected ${role} pooler identity`);
    if (role === 'dgcharge_app') {
      const row = await connection.query("SELECT count(*)::int AS total FROM public.permissions");
      if (row.rows[0]?.total !== 70) throw new Error('App reference permission check failed');
      const spatial = await connection.query('SELECT ST_X(ST_SetSRID(ST_MakePoint(96,16),4326)) AS longitude');
      if (spatial.rows[0]?.longitude !== 96) throw new Error('App PostGIS search path check failed');
    } else {
      const lookup = await connection.query("SELECT * FROM public.dg_auth_lookup('staff',$1)", [email]);
      if (lookup.rowCount !== 1 || lookup.rows[0].id !== values.adminId
        || !await argon2.verify(lookup.rows[0].password_hash, values.demoPassword)) throw new Error('Auth role login lookup failed');
      const refresh = createHash('sha256').update(randomBytes(32)).digest('hex');
      const sid = await connection.query("SELECT public.dg_auth_issue_mode($1,$2,$3,'staff') AS sid", [values.adminId, lookup.rows[0].password_hash, refresh]);
      if (!sid.rows[0]?.sid) throw new Error('Auth role session issue failed');
    }
    await connection.query('ROLLBACK');
  } finally {
    await connection.end().catch(() => {});
  }
}

async function main() {
  const ca = readFileSync(resolve(directory, 'supabase-ca.crt'), 'utf8');
  if (!ca.includes('-----BEGIN CERTIFICATE-----')) throw new Error('Supabase certificate missing or invalid');
  const values = credentials();
  writeEnvironment(values, ca);
  if (process.argv.includes('--prepare')) {
    console.log('Local demo credentials and server environment prepared. No database connection made.');
    return;
  }
  const adminPassword = process.env.DGCHARGE_SUPABASE_ADMIN_PASSWORD;
  delete process.env.DGCHARGE_SUPABASE_ADMIN_PASSWORD;
  if (!adminPassword) throw new Error('Administrator password required');
  const admin = client('postgres', adminPassword, ca, 5432);
  try {
    await admin.connect();
    await provision(admin, values);
  } finally {
    await admin.end().catch(() => {});
  }
  console.log('Demo root account, signing key and runtime roles provisioned.');
  for (const [role, password] of [['dgcharge_app', values.appPassword], ['dgcharge_auth_login', values.authPassword]]) {
    for (let attempt = 1; ; attempt++) {
      try { await verifyRole(role, password, ca, values); break; }
      catch (error) {
        if (attempt >= 3) throw error;
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }
    console.log(`${role}: transaction pooler and permissions verified`);
  }
}

main().catch(error => {
  // PostgreSQL errors can carry supplied values in their detail. Report the code only.
  console.error('Demo provisioning failed:', error.code || error.message);
  process.exitCode = 1;
});
