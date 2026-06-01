import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from './migrate.js';
import * as schema from './schema.js';

export type WarehouseDatabase = ReturnType<typeof drizzle<typeof schema>>;

export function createDatabase(dbPath: string): {
  sqlite: Database.Database;
  db: WarehouseDatabase;
} {
  const sqlite = new Database(dbPath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  migrate(sqlite);
  const db = drizzle(sqlite, { schema });
  return { sqlite, db };
}
