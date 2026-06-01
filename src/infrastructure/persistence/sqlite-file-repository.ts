import { and, asc, count, eq, inArray, isNull } from 'drizzle-orm';
import type { WarehouseFile } from '../../domain/entities/warehouse-file.js';
import type { FileRepositoryPort } from '../../domain/ports/file-repository.port.js';
import type { WarehouseFolderId } from '../../domain/value-objects/warehouse-folder.js';
import { NotFoundError } from '../../shared/errors.js';
import type { WarehouseDatabase } from './create-database.js';
import { files } from './schema.js';

function mapRow(row: typeof files.$inferSelect): WarehouseFile {
  return {
    id: row.id,
    folderId: row.folderId as WarehouseFolderId,
    directoryId: row.directoryId,
    displayName: row.displayName,
    storageKey: row.storageKey,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    uploadedByUserId: row.uploadedByUserId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class SqliteFileRepository implements FileRepositoryPort {
  constructor(private readonly db: WarehouseDatabase) {}

  async insert(file: WarehouseFile): Promise<WarehouseFile> {
    await this.db.insert(files).values({
      id: file.id,
      folderId: file.folderId,
      directoryId: file.directoryId,
      displayName: file.displayName,
      storageKey: file.storageKey,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
      uploadedByUserId: file.uploadedByUserId,
      createdAt: file.createdAt,
      updatedAt: file.updatedAt,
    });
    return file;
  }

  async findById(id: string): Promise<WarehouseFile | null> {
    const rows = await this.db.select().from(files).where(eq(files.id, id)).limit(1);
    return rows[0] ? mapRow(rows[0]) : null;
  }

  async listInDirectory(
    rootFolderId: WarehouseFolderId,
    directoryId: string | null,
  ): Promise<readonly WarehouseFile[]> {
    const condition =
      directoryId === null
        ? and(eq(files.folderId, rootFolderId), isNull(files.directoryId))
        : and(eq(files.folderId, rootFolderId), eq(files.directoryId, directoryId));

    const rows = await this.db
      .select()
      .from(files)
      .where(condition)
      .orderBy(asc(files.displayName));
    return rows.map(mapRow);
  }

  async countInRootFolder(rootFolderId: WarehouseFolderId): Promise<number> {
    const rows = await this.db
      .select({ value: count() })
      .from(files)
      .where(eq(files.folderId, rootFolderId));
    return Number(rows[0]?.value ?? 0);
  }

  async countInDirectory(directoryId: string): Promise<number> {
    const rows = await this.db
      .select({ value: count() })
      .from(files)
      .where(eq(files.directoryId, directoryId));
    return Number(rows[0]?.value ?? 0);
  }

  async updateLocation(
    id: string,
    rootFolderId: WarehouseFolderId,
    directoryId: string | null,
    storageKey: string,
  ): Promise<WarehouseFile> {
    const existing = await this.findById(id);
    if (!existing) {
      throw new NotFoundError('File not found');
    }
    const updatedAt = new Date();
    await this.db
      .update(files)
      .set({ folderId: rootFolderId, directoryId, storageKey, updatedAt })
      .where(eq(files.id, id));
    return { ...existing, folderId: rootFolderId, directoryId, storageKey, updatedAt };
  }

  async delete(id: string): Promise<void> {
    await this.db.delete(files).where(eq(files.id, id));
  }

  async listByDirectoryIds(directoryIds: readonly string[]): Promise<readonly WarehouseFile[]> {
    if (directoryIds.length === 0) {
      return [];
    }
    const rows = await this.db
      .select()
      .from(files)
      .where(inArray(files.directoryId, [...directoryIds]));
    return rows.map(mapRow);
  }
}
