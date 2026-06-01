import type { WarehouseFolderId } from '../domain/value-objects/warehouse-folder.js';

export interface BlobLocation {
  readonly rootFolderId: WarehouseFolderId;
  readonly directoryId: string | null;
  readonly storageKey: string;
}

export function directorySegment(directoryId: string | null): string {
  return directoryId ?? '_root';
}
