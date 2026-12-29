import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { Pool, PoolClient, QueryResultRow } from 'pg';
@Injectable()
export class AuthDatabase implements OnApplicationShutdown {
  private pool?: Pool;
  private async connectPool(): Promise<Pool> {
    if (!this.pool) {
      const password = process.env.AUTH_DB_PASSWORD;
      if (!password || process.env.AUTH_DB_HOST !== '127.0.0.1' || process.env.AUTH_DB_PORT !== '5432' || process.env.AUTH_DB_NAME !== 'dgcharge' || process.env.AUTH_DB_USER !== 'dgcharge_auth_login') throw new Error('Auth database configuration required');
      this.pool = new Pool({host:'127.0.0.1',port:5432,database:'dgcharge',user:'dgcharge_auth_login',password,max:4,connectionTimeoutMillis:3000,statement_timeout:5000,application_name:'dgcharge-auth'});
      this.pool.on('error', () => console.error('Idle auth database connection failed'));
    }
    return this.pool;
  }
  async transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await (await this.connectPool()).connect(); let broken = false;
    try {
      await client.query('BEGIN');
      const check = await client.query("SELECT current_database()='dgcharge' AND inet_server_port()=5432 AND session_user='dgcharge_auth_login' AND current_user=session_user AS ok");
      if (check.rows[0]?.ok !== true) throw new Error('Unexpected auth database identity');
      const result = await work(client); await client.query('COMMIT'); return result;
    } catch (error) { try { await client.query('ROLLBACK'); } catch { broken = true; } throw error; }
    finally { client.release(broken); }
  }
  query<T extends QueryResultRow = QueryResultRow>(sql: string, values: unknown[] = []) { return this.transaction(c => c.query<T>(sql, values)); }
  async onApplicationShutdown() { await this.pool?.end(); }
}
