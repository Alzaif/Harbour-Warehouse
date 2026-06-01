import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { WarehouseService } from '../application/warehouse-service.js';
import { SystemClock } from '../infrastructure/adapters/system-clock.js';
import { loadConfig, type WarehouseConfig } from '../infrastructure/config/load-config.js';
import { createDatabase } from '../infrastructure/persistence/create-database.js';
import { SqliteDirectoryRepository } from '../infrastructure/persistence/sqlite-directory-repository.js';
import { SqliteFileRepository } from '../infrastructure/persistence/sqlite-file-repository.js';
import { SqliteUserRepository } from '../infrastructure/persistence/sqlite-user-repository.js';
import { InMemoryMessageBus } from '../infrastructure/messaging/in-memory-message-bus.js';
import { LocalFilesystemBlobStore } from '../infrastructure/storage/local-filesystem-blob-store.js';

export interface WarehouseDependencies {
  readonly config: WarehouseConfig;
  readonly users: SqliteUserRepository;
  readonly warehouse: WarehouseService;
}

export async function createWarehouseDependencies(
  env: NodeJS.ProcessEnv = process.env,
): Promise<WarehouseDependencies> {
  const config = loadConfig(env);
  await mkdir(config.DATA_DIR, { recursive: true });
  await mkdir(dirname(config.DB_PATH), { recursive: true });

  const { db } = createDatabase(config.DB_PATH);
  const clock = new SystemClock();
  const users = new SqliteUserRepository(db, clock);
  const files = new SqliteFileRepository(db);
  const directories = new SqliteDirectoryRepository(db);
  const blobs = new LocalFilesystemBlobStore(config.DATA_DIR);
  const bus = new InMemoryMessageBus();

  const warehouse = new WarehouseService({
    files,
    directories,
    blobs,
    clock,
    bus,
    maxUploadBytes: config.MAX_UPLOAD_BYTES,
  });

  return { config, users, warehouse };
}
