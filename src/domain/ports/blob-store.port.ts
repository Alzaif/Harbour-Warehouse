import type { ReadStream } from 'node:fs';
import type { BlobLocation } from '../../shared/blob-location.js';

export interface BlobReadStreamResult {
  readonly stream: ReadStream;
  readonly sizeBytes: number;
}

export interface BlobStorePort {
  write(location: BlobLocation, data: Buffer): Promise<void>;
  move(from: BlobLocation, to: BlobLocation): Promise<void>;
  delete(location: BlobLocation): Promise<void>;
  openReadStream(
    location: BlobLocation,
    range?: { start: number; end: number },
  ): Promise<BlobReadStreamResult>;
  stat(location: BlobLocation): Promise<{ sizeBytes: number }>;
}
