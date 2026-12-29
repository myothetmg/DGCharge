import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { Pool, PoolClient, QueryResultRow } from 'pg';
import { databaseConfig } from './database-config';
@Injectable()
export class AuthDatabase implements OnApplicationShutdown {
  private pool?: Pool;
  private async connectPool(): Promise<Pool> {
    if (!this.pool) {
      this.pool = new Pool(databaseConfig(true));
      this.pool.on('error', () => console.error('Idle auth database connection failed'));
    }
    return this.pool;
  }
  async transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await (await this.connectPool()).connect(); let broken = false;
    try {
      await client.query('BEGIN');
      const expectedDatabase = process.env.DGCHARGE_DB_MODE === 'supabase' ? 'postgres' : 'dgcharge';
      const check = await client.query("SELECT current_database()=$1 AND inet_server_port()=5432 AND session_user='dgcharge_auth_login' AND current_user=session_user AS ok", [expectedDatabase]);
      if (check.rows[0]?.ok !== true) throw new Error('Unexpected auth database identity');
      const result = await work(client); await client.query('COMMIT'); return result;
    } catch (error) { try { await client.query('ROLLBACK'); } catch { broken = true; } throw error; }
    finally { client.release(broken); }
  }
  query<T extends QueryResultRow = QueryResultRow>(sql: string, values: unknown[] = []) { return this.transaction(c => c.query<T>(sql, values)); }
  async onApplicationShutdown() { await this.pool?.end(); }
}
