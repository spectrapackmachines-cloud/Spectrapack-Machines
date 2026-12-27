import 'server-only';
import { Pool } from 'pg';

export const usesPostgres = () => process.env.DATABASE_PROVIDER === 'postgresql';

let pool: Pool | undefined;

export function getPostgresPool() {
  if (!usesPostgres() || !process.env.DATABASE_URL) {
    throw new Error('The server-only PostgreSQL DATABASE_URL is not configured.');
  }
  pool ||= new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 8,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
    statement_timeout: 10000,
    application_name: 'spectra-web-auth',
  });
  return pool;
}
