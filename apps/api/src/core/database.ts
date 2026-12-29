import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { Pool, PoolClient, QueryResultRow } from 'pg';
import { databaseConfig } from './database-config';
@Injectable()
export class Database implements OnApplicationShutdown {
  private readonly pool = new Pool(databaseConfig());
  constructor() { this.pool.on('error', () => console.error('Idle database connection failed')); }
  query<T extends QueryResultRow = QueryResultRow>(sql: string, values: unknown[] = []) { return this.pool.query<T>(sql, values); }
  async transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect(); let broken = false;
    try { await client.query('BEGIN'); const result = await work(client); await client.query('COMMIT'); return result; }
    catch (error) { try { await client.query('ROLLBACK'); } catch { broken = true; } throw error; }
    finally { client.release(broken); }
  }
  async withClient<T>(client: PoolClient | undefined, work: (client: PoolClient) => Promise<T>): Promise<T> { return client ? work(client) : this.transaction(work); }
  async onApplicationShutdown() { await this.pool.end(); }
}
