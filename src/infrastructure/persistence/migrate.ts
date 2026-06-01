import type Database from 'better-sqlite3';

export function migrate(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      display_name TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS directories (
      id TEXT PRIMARY KEY,
      root_folder_id TEXT NOT NULL,
      parent_id TEXT,
      name TEXT NOT NULL,
      created_by_user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (parent_id) REFERENCES directories(id)
    );
    CREATE INDEX IF NOT EXISTS directories_root_parent_idx
      ON directories(root_folder_id, parent_id);
    CREATE TABLE IF NOT EXISTS files (
      id TEXT PRIMARY KEY,
      folder_id TEXT NOT NULL,
      directory_id TEXT,
      display_name TEXT NOT NULL,
      storage_key TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      uploaded_by_user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (directory_id) REFERENCES directories(id)
    );
    CREATE INDEX IF NOT EXISTS files_folder_id_idx ON files(folder_id);
  `);

  const columns = db.prepare(`PRAGMA table_info(files)`).all() as { name: string }[];
  if (!columns.some((column) => column.name === 'directory_id')) {
    db.exec(`ALTER TABLE files ADD COLUMN directory_id TEXT REFERENCES directories(id)`);
  }

  db.exec(`CREATE INDEX IF NOT EXISTS files_directory_id_idx ON files(directory_id)`);
}
