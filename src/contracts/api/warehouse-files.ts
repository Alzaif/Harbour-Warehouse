import type { WarehouseFolderId } from '../../domain/value-objects/warehouse-folder.js';

export interface WarehouseFolderDto {
  readonly id: WarehouseFolderId;
  readonly name: string;
  readonly description: string;
  readonly itemCount: number;
}

export interface WarehouseDirectoryDto {
  readonly id: string;
  readonly rootFolderId: WarehouseFolderId;
  readonly parentId: string | null;
  readonly name: string;
  readonly createdByUserId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface WarehouseBrowseDto {
  readonly rootFolderId: WarehouseFolderId;
  readonly directoryId: string | null;
  readonly breadcrumbs: readonly WarehouseBreadcrumbDto[];
  readonly directories: readonly WarehouseDirectoryDto[];
  readonly files: readonly WarehouseFileDto[];
}

export interface WarehouseBreadcrumbDto {
  readonly id: string | null;
  readonly name: string;
}

export interface WarehouseFileDto {
  readonly id: string;
  readonly folderId: WarehouseFolderId;
  readonly directoryId: string | null;
  readonly displayName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly uploadedByUserId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateDirectoryRequestDto {
  readonly name: string;
  readonly parentDirectoryId?: string | null;
}

export interface MoveDirectoryRequestDto {
  readonly rootFolderId: WarehouseFolderId;
  readonly parentDirectoryId?: string | null;
}

export interface MoveFileRequestDto {
  readonly folderId: WarehouseFolderId;
  readonly directoryId?: string | null;
}
