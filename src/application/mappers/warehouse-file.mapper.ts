import type { WarehouseFileDto, WarehouseFolderDto } from '../../contracts/api/warehouse-files.js';
import type { WarehouseFile } from '../../domain/entities/warehouse-file.js';
import {
  WAREHOUSE_FOLDERS,
  type WarehouseFolderId,
} from '../../domain/value-objects/warehouse-folder.js';

export function toFileDto(file: WarehouseFile): WarehouseFileDto {
  return {
    id: file.id,
    folderId: file.folderId,
    directoryId: file.directoryId,
    displayName: file.displayName,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    uploadedByUserId: file.uploadedByUserId,
    createdAt: file.createdAt.toISOString(),
    updatedAt: file.updatedAt.toISOString(),
  };
}

export function toFolderDto(
  id: WarehouseFolderId,
  itemCount: number,
): WarehouseFolderDto {
  const meta = WAREHOUSE_FOLDERS.find((f) => f.id === id)!;
  return {
    id: meta.id,
    name: meta.name,
    description: meta.description,
    itemCount,
  };
}
