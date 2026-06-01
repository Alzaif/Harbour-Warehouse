import { createReadStream } from 'node:fs';
import { mkdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { BlobReadStreamResult, BlobStorePort } from '../../domain/ports/blob-store.port.js';
import type { BlobLocation } from '../../shared/blob-location.js';
import { directorySegment } from '../../shared/blob-location.js';
import { NotFoundError } from '../../shared/errors.js';

export class LocalFilesystemBlobStore implements BlobStorePort {
  constructor(private readonly dataDir: string) {}

  private modernPath(location: BlobLocation): string {
    return join(
      this.dataDir,
      'files',
      location.rootFolderId,
      directorySegment(location.directoryId),
      location.storageKey,
    );
  }

  private legacyPath(location: BlobLocation): string {
    return join(this.dataDir, 'files', location.rootFolderId, location.storageKey);
  }

  private async resolveExistingPath(location: BlobLocation): Promise<string> {
    const modern = this.modernPath(location);
    try {
      await stat(modern);
      return modern;
    } catch {
      const legacy = this.legacyPath(location);
      try {
        await stat(legacy);
        return legacy;
      } catch {
        throw new NotFoundError('Blob not found');
      }
    }
  }

  async write(location: BlobLocation, data: Buffer): Promise<void> {
    const path = this.modernPath(location);
    await mkdir(join(path, '..'), { recursive: true });
    await writeFile(path, data);
  }

  async move(from: BlobLocation, to: BlobLocation): Promise<void> {
    const sourcePath = await this.resolveExistingPath(from);
    const destPath = this.modernPath(to);
    await mkdir(join(destPath, '..'), { recursive: true });
    await rename(sourcePath, destPath);
  }

  async delete(location: BlobLocation): Promise<void> {
    for (const path of [this.modernPath(location), this.legacyPath(location)]) {
      try {
        await unlink(path);
        return;
      } catch {
        /* try next path */
      }
    }
  }

  async stat(location: BlobLocation): Promise<{ sizeBytes: number }> {
    const path = await this.resolveExistingPath(location);
    const info = await stat(path);
    return { sizeBytes: info.size };
  }

  async openReadStream(
    location: BlobLocation,
    range?: { start: number; end: number },
  ): Promise<BlobReadStreamResult> {
    const path = await this.resolveExistingPath(location);
    const info = await stat(path);
    const stream = createReadStream(path, range ? { start: range.start, end: range.end } : {});
    return { stream, sizeBytes: info.size };
  }
}
