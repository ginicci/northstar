import 'server-only'

import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema'

// pg.Pool opens no connection until the first query, so importing this while the
// credit system is switched off (no DATABASE_URL) is harmless.
export const pool = new Pool({ connectionString: process.env.DATABASE_URL })
export const db = drizzle(pool, { schema })
