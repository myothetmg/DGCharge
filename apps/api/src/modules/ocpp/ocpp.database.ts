import {
    Injectable,
    OnApplicationShutdown
} from '@nestjs/common';

import {
    Pool,
    PoolClient,
    QueryResultRow
} from 'pg';

@Injectable()
export class OcppDatabase
implements OnApplicationShutdown {

    private pool?: Pool;

    private stopping = false;

    private getPool(): Pool {

        if (this.stopping) {
            throw new Error(
                'OCPP database is stopping'
            );
        }

        if (!this.pool) {

            const host =
                process.env.OCPP_DB_HOST;

            const port =
                process.env.OCPP_DB_PORT;

            const database =
                process.env.OCPP_DB_NAME;

            const user =
                process.env.OCPP_DB_USER;

            const password =
                process.env.OCPP_DB_PASSWORD;

            if (
                host !== '127.0.0.1' ||
                port !== '5432' ||
                database !== 'dgcharge' ||
                user !== 'dgcharge_ocpp_login' ||
                !password ||
                !/^[A-Za-z0-9_-]{43}$/.test(password)
            ) {
                throw new Error(
                    'OCPP database configuration required'
                );
            }

            this.pool = new Pool({

                host,

                port: 5432,

                database,

                user,

                password,

                max: 4,

                connectionTimeoutMillis: 3000,

                idleTimeoutMillis: 30000,

                statement_timeout: 5000,

                application_name: 'dgcharge-ocpp'

            });

            this.pool.on('error', () => {

                console.error(
                    'Idle OCPP database connection failed'
                );

            });
        }

        return this.pool;
    }

    async transaction<T>(
        work: (
            client: PoolClient
        ) => Promise<T>
    ): Promise<T> {

        const client =
            await this.getPool().connect();

        let broken = false;

        try {

            await client.query('BEGIN');

            const check = await client.query(`
                SELECT
                    current_database() = 'dgcharge'
                    AND inet_server_port() = 5432
                    AND session_user = 'dgcharge_ocpp_login'
                    AND current_user = session_user
                    AS ok
            `);

            if (check.rows[0]?.ok !== true) {

                throw new Error(
                    'Unexpected OCPP database identity'
                );

            }

            const result = await work(client);

            await client.query('COMMIT');

            return result;

        } catch (error) {

            try {

                await client.query('ROLLBACK');

            } catch {

                broken = true;

            }

            throw error;

        } finally {

            client.release(broken);

        }
    }

    query<T extends QueryResultRow = QueryResultRow>(
        sql: string,
        values: unknown[] = []
    ) {

        return this.transaction(
            client => client.query<T>(
                sql,
                values
            )
        );
    }

    // DGCHARGE_OCPP_DATABASE_SHUTDOWN_V1

    private shutdownPromise?: Promise<void>;

    onApplicationShutdown(): Promise<void> {

        if (!this.shutdownPromise) {

            this.stopping = true;

            this.shutdownPromise =
                this.shutdownPool();

        }

        return this.shutdownPromise;
    }

    private async shutdownPool(): Promise<void> {

        const pool = this.pool;

        this.pool = undefined;

        if (!pool) {
            return;
        }

        let timer: NodeJS.Timeout | undefined;

        try {

            const completed =
                await Promise.race([

                    pool.end().then(
                        () => true,
                        () => false
                    ),

                    new Promise<boolean>(resolve => {

                        timer = setTimeout(
                            () => resolve(false),
                            5000
                        );

                    })

                ]);

            if (!completed) {

                console.warn(
                    'OCPP database pool shutdown incomplete'
                );

            }

        } finally {

            if (timer) {
                clearTimeout(timer);
            }
        }
    }
}