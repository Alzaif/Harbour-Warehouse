import type { WarehouseFolderId } from '../value-objects/warehouse-folder.js';

export interface WarehouseFile {
  readonly id: string;
  readonly folderId: WarehouseFolderId;
  readonly directoryId: string | null;
  readonly displayName: string;
  readonly storageKey: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly uploadedByUserId: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}
