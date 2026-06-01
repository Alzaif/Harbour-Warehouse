import type { WarehouseDirectory } from '../entities/warehouse-directory.js';
import type { WarehouseFolderId } from '../value-objects/warehouse-folder.js';

export interface DirectoryRepositoryPort {
  insert(directory: WarehouseDirectory): Promise<WarehouseDirectory>;
  findById(id: string): Promise<WarehouseDirectory | null>;
  listChildren(
    rootFolderId: WarehouseFolderId,
    parentId: string | null,
  ): Promise<readonly WarehouseDirectory[]>;
  findSiblingByName(
    rootFolderId: WarehouseFolderId,
    parentId: string | null,
    name: string,
  ): Promise<WarehouseDirectory | null>;
  updateParent(
    id: string,
    rootFolderId: WarehouseFolderId,
    parentId: string | null,
  ): Promise<WarehouseDirectory>;
  updateRootFolderForIds(
    ids: readonly string[],
    rootFolderId: WarehouseFolderId,
  ): Promise<void>;
  delete(id: string): Promise<void>;
  listDescendants(rootDirectoryId: string): Promise<readonly WarehouseDirectory[]>;
  countChildren(directoryId: string): Promise<number>;
}
