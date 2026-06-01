import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { migrate } from '@/infrastructure/persistence/migrate';

describe('migrate', () => {
  it('adds directory_id to an existing files table', () => {
    const dir = mkdtempSync(join(tmpdir(), 'warehouse-migrate-'));
    const dbPath = join(dir, 'legacy.db');

    try {
      const legacy = new Database(dbPath);
      legacy.exec(`
        CREATE TABLE files (
          id TEXT PRIMARY KEY,
          folder_id TEXT NOT NULL,
          display_name TEXT NOT NULL,
          storage_key TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          size_bytes INTEGER NOT NULL,
          uploaded_by_user_id TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
      `);
      legacy.close();

      const db = new Database(dbPath);
      expect(() => migrate(db)).not.toThrow();

      const columns = db.prepare(`PRAGMA table_info(files)`).all() as { name: string }[];
      expect(columns.some((column) => column.name === 'directory_id')).toBe(true);
      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
