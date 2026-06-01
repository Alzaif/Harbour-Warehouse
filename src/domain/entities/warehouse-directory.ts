import type { WarehouseFolderId } from '../value-objects/warehouse-folder.js';

export interface WarehouseDirectory {
  readonly id: string;
  readonly rootFolderId: WarehouseFolderId;
  readonly parentId: string | null;
  readonly name: string;
  readonly createdByUserId: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}
