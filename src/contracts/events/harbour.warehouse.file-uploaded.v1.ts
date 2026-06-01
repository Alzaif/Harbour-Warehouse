export const WAREHOUSE_FILE_UPLOADED_SCHEMA_ID = 'harbour.warehouse.file-uploaded.v1' as const;

export interface WarehouseFileUploadedV1 {
  readonly schemaId: typeof WAREHOUSE_FILE_UPLOADED_SCHEMA_ID;
  readonly fileId: string;
  readonly folderId: string;
  readonly uploadedByUserId: string;
  readonly occurredAt: string;
}
