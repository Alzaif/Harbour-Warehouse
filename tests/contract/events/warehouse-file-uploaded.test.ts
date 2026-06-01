import { describe, expect, it } from 'vitest';
import { toWarehouseFileUploadedV1 } from '@/application/mappers/integration-events.mapper';
import { warehouseFileUploadedEvent } from '@/domain/events/warehouse-file-uploaded';

describe('warehouse file uploaded contract', () => {
  it('maps domain event to v1 integration shape', () => {
    const domain = warehouseFileUploadedEvent({
      fileId: 'f1',
      folderId: 'pictures',
      uploadedByUserId: 'u1',
      occurredAt: new Date('2026-05-28T12:00:00.000Z'),
    });

    const dto = toWarehouseFileUploadedV1(domain);
    expect(dto.schemaId).toBe('harbour.warehouse.file-uploaded.v1');
    expect(dto.fileId).toBe('f1');
  });
});
