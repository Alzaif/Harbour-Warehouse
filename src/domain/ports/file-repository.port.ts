import type { WarehouseFile } from '../entities/warehouse-file.js';
import type { WarehouseFolderId } from '../value-objects/warehouse-folder.js';

export interface FileRepositoryPort {
  insert(file: WarehouseFile): Promise<WarehouseFile>;
  findById(id: string): Promise<WarehouseFile | null>;
  listInDirectory(
    rootFolderId: WarehouseFolderId,
    directoryId: string | null,
  ): Promise<readonly WarehouseFile[]>;
  countInRootFolder(rootFolderId: WarehouseFolderId): Promise<number>;
  countInDirectory(directoryId: string): Promise<number>;
  updateLocation(
    id: string,
    rootFolderId: WarehouseFolderId,
    directoryId: string | null,
    storageKey: string,
  ): Promise<WarehouseFile>;
  delete(id: string): Promise<void>;
  listByDirectoryIds(directoryIds: readonly string[]): Promise<readonly WarehouseFile[]>;
}
