import type { WarehouseFileUploadedV1 } from '../../contracts/events/harbour.warehouse.file-uploaded.v1.js';
import { WAREHOUSE_FILE_UPLOADED_SCHEMA_ID } from '../../contracts/events/harbour.warehouse.file-uploaded.v1.js';
import type { WarehouseFileUploadedEvent } from '../../domain/events/warehouse-file-uploaded.js';

export function toWarehouseFileUploadedV1(
  event: WarehouseFileUploadedEvent,
): WarehouseFileUploadedV1 {
  return {
    schemaId: WAREHOUSE_FILE_UPLOADED_SCHEMA_ID,
    fileId: event.fileId,
    folderId: event.folderId,
    uploadedByUserId: event.uploadedByUserId,
    occurredAt: event.occurredAt,
  };
}
