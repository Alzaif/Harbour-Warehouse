import { and, asc, count, eq, inArray, isNull } from 'drizzle-orm';
import type { WarehouseDirectory } from '../../domain/entities/warehouse-directory.js';
import type { DirectoryRepositoryPort } from '../../domain/ports/directory-repository.port.js';
import type { WarehouseFolderId } from '../../domain/value-objects/warehouse-folder.js';
import { NotFoundError } from '../../shared/errors.js';
import type { WarehouseDatabase } from './create-database.js';
import { directories } from './schema.js';

function mapRow(row: typeof directories.$inferSelect): WarehouseDirectory {
  return {
    id: row.id,
    rootFolderId: row.rootFolderId as WarehouseFolderId,
    parentId: row.parentId,
    name: row.name,
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class SqliteDirectoryRepository implements DirectoryRepositoryPort {
  constructor(private readonly db: WarehouseDatabase) {}

  async insert(directory: WarehouseDirectory): Promise<WarehouseDirectory> {
    await this.db.insert(directories).values({
      id: directory.id,
      rootFolderId: directory.rootFolderId,
      parentId: directory.parentId,
      name: directory.name,
      createdByUserId: directory.createdByUserId,
      createdAt: directory.createdAt,
      updatedAt: directory.updatedAt,
    });
    return directory;
  }

  async findById(id: string): Promise<WarehouseDirectory | null> {
    const rows = await this.db.select().from(directories).where(eq(directories.id, id)).limit(1);
    return rows[0] ? mapRow(rows[0]) : null;
  }

  async listChildren(
    rootFolderId: WarehouseFolderId,
    parentId: string | null,
  ): Promise<readonly WarehouseDirectory[]> {
    const condition =
      parentId === null
        ? and(eq(directories.rootFolderId, rootFolderId), isNull(directories.parentId))
        : and(eq(directories.rootFolderId, rootFolderId), eq(directories.parentId, parentId));

    const rows = await this.db
      .select()
      .from(directories)
      .where(condition)
      .orderBy(asc(directories.name));
    return rows.map(mapRow);
  }

  async findSiblingByName(
    rootFolderId: WarehouseFolderId,
    parentId: string | null,
    name: string,
  ): Promise<WarehouseDirectory | null> {
    const condition =
      parentId === null
        ? and(
            eq(directories.rootFolderId, rootFolderId),
            isNull(directories.parentId),
            eq(directories.name, name),
          )
        : and(
            eq(directories.rootFolderId, rootFolderId),
            eq(directories.parentId, parentId),
            eq(directories.name, name),
          );

    const rows = await this.db.select().from(directories).where(condition).limit(1);
    return rows[0] ? mapRow(rows[0]) : null;
  }

  async updateParent(
    id: string,
    rootFolderId: WarehouseFolderId,
    parentId: string | null,
  ): Promise<WarehouseDirectory> {
    const existing = await this.findById(id);
    if (!existing) {
      throw new NotFoundError('Directory not found');
    }
    const updatedAt = new Date();
    await this.db
      .update(directories)
      .set({ rootFolderId, parentId, updatedAt })
      .where(eq(directories.id, id));
    return { ...existing, rootFolderId, parentId, updatedAt };
  }

  async updateRootFolderForIds(
    ids: readonly string[],
    rootFolderId: WarehouseFolderId,
  ): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    const updatedAt = new Date();
    await this.db
      .update(directories)
      .set({ rootFolderId, updatedAt })
      .where(inArray(directories.id, [...ids]));
  }

  async delete(id: string): Promise<void> {
    await this.db.delete(directories).where(eq(directories.id, id));
  }

  async listDescendants(rootDirectoryId: string): Promise<readonly WarehouseDirectory[]> {
    const collected: WarehouseDirectory[] = [];
    let frontier = [rootDirectoryId];

    while (frontier.length > 0) {
      const rows = await this.db
        .select()
        .from(directories)
        .where(inArray(directories.parentId, frontier))
        .orderBy(asc(directories.name));

      const children = rows.map(mapRow);
      collected.push(...children);
      frontier = children.map((child) => child.id);
    }

    return collected;
  }

  async countChildren(directoryId: string): Promise<number> {
    const rows = await this.db
      .select({ value: count() })
      .from(directories)
      .where(eq(directories.parentId, directoryId));
    return Number(rows[0]?.value ?? 0);
  }
}
