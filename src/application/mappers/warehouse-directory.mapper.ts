import type { WarehouseDirectoryDto } from '../../contracts/api/warehouse-files.js';
import type { WarehouseDirectory } from '../../domain/entities/warehouse-directory.js';

export function toDirectoryDto(directory: WarehouseDirectory): WarehouseDirectoryDto {
  return {
    id: directory.id,
    rootFolderId: directory.rootFolderId,
    parentId: directory.parentId,
    name: directory.name,
    createdByUserId: directory.createdByUserId,
    createdAt: directory.createdAt.toISOString(),
    updatedAt: directory.updatedAt.toISOString(),
  };
}
