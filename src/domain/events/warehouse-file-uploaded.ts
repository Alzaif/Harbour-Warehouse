import type { WarehouseFolderId } from '../value-objects/warehouse-folder.js';

export interface WarehouseFileUploadedEvent {
  readonly type: 'harbour.domain.warehouse-file-uploaded';
  readonly fileId: string;
  readonly folderId: WarehouseFolderId;
  readonly uploadedByUserId: string;
  readonly occurredAt: string;
}

export function warehouseFileUploadedEvent(params: {
  fileId: string;
  folderId: WarehouseFolderId;
  uploadedByUserId: string;
  occurredAt: Date;
}): WarehouseFileUploadedEvent {
  return {
    type: 'harbour.domain.warehouse-file-uploaded',
    fileId: params.fileId,
    folderId: params.folderId,
    uploadedByUserId: params.uploadedByUserId,
    occurredAt: params.occurredAt.toISOString(),
  };
}
