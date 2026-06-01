import { describe, expect, it, vi } from 'vitest';
import { WarehouseService } from '@/application/warehouse-service';
import type { BlobStorePort } from '@/domain/ports/blob-store.port';
import type { DirectoryRepositoryPort } from '@/domain/ports/directory-repository.port';
import type { FileRepositoryPort } from '@/domain/ports/file-repository.port';
import type { WarehouseDirectory } from '@/domain/entities/warehouse-directory';
import type { WarehouseFile } from '@/domain/entities/warehouse-file';

const actor = {
  id: 'user-1',
  email: 'a@harbour.local',
  displayName: 'Alice',
  createdAt: new Date(),
  updatedAt: new Date(),
};

function createService(overrides: {
  files?: Partial<FileRepositoryPort>;
  directories?: Partial<DirectoryRepositoryPort>;
  blobs?: Partial<BlobStorePort>;
} = {}) {
  const storedFiles: WarehouseFile[] = [];
  const storedDirectories: WarehouseDirectory[] = [];

  const files: FileRepositoryPort = {
    insert: vi.fn(async (file) => {
      storedFiles.push(file);
      return file;
    }),
    findById: vi.fn(async (id) => storedFiles.find((f) => f.id === id) ?? null),
    listInDirectory: vi.fn(async (rootFolderId, directoryId) =>
      storedFiles.filter(
        (file) => file.folderId === rootFolderId && file.directoryId === directoryId,
      ),
    ),
    countInRootFolder: vi.fn(
      async (rootFolderId) => storedFiles.filter((file) => file.folderId === rootFolderId).length,
    ),
    countInDirectory: vi.fn(
      async (directoryId) => storedFiles.filter((file) => file.directoryId === directoryId).length,
    ),
    updateLocation: vi.fn(async (id, rootFolderId, directoryId, storageKey) => {
      const file = storedFiles.find((entry) => entry.id === id)!;
      const updated = { ...file, folderId: rootFolderId, directoryId, storageKey, updatedAt: new Date() };
      storedFiles.splice(storedFiles.indexOf(file), 1, updated);
      return updated;
    }),
    delete: vi.fn(async (id) => {
      const idx = storedFiles.findIndex((file) => file.id === id);
      if (idx >= 0) storedFiles.splice(idx, 1);
    }),
    listByDirectoryIds: vi.fn(async (directoryIds) =>
      storedFiles.filter((file) => file.directoryId && directoryIds.includes(file.directoryId)),
    ),
    ...overrides.files,
  };

  const directories: DirectoryRepositoryPort = {
    insert: vi.fn(async (directory) => {
      storedDirectories.push(directory);
      return directory;
    }),
    findById: vi.fn(async (id) => storedDirectories.find((entry) => entry.id === id) ?? null),
    listChildren: vi.fn(async (rootFolderId, parentId) =>
      storedDirectories.filter(
        (entry) => entry.rootFolderId === rootFolderId && entry.parentId === parentId,
      ),
    ),
    findSiblingByName: vi.fn(async (rootFolderId, parentId, name) =>
      storedDirectories.find(
        (entry) =>
          entry.rootFolderId === rootFolderId &&
          entry.parentId === parentId &&
          entry.name === name,
      ) ?? null,
    ),
    updateParent: vi.fn(async (id, rootFolderId, parentId) => {
      const directory = storedDirectories.find((entry) => entry.id === id)!;
      const updated = { ...directory, rootFolderId, parentId, updatedAt: new Date() };
      storedDirectories.splice(storedDirectories.indexOf(directory), 1, updated);
      return updated;
    }),
    updateRootFolderForIds: vi.fn(async () => undefined),
    delete: vi.fn(async (id) => {
      const idx = storedDirectories.findIndex((entry) => entry.id === id);
      if (idx >= 0) storedDirectories.splice(idx, 1);
    }),
    listDescendants: vi.fn(async () => []),
    countChildren: vi.fn(async () => 0),
    ...overrides.directories,
  };

  const blobs: BlobStorePort = {
    write: vi.fn(async () => undefined),
    move: vi.fn(async () => undefined),
    delete: vi.fn(async () => undefined),
    stat: vi.fn(async () => ({ sizeBytes: 10 })),
    openReadStream: vi.fn(async () => ({
      stream: { [Symbol.asyncIterator]: async function* () { yield Buffer.from('hi'); } } as never,
      sizeBytes: 10,
    })),
    ...overrides.blobs,
  };

  const bus = { publish: vi.fn(async () => undefined) };

  const service = new WarehouseService({
    files,
    directories,
    blobs,
    bus,
    clock: { now: () => new Date('2026-05-28T12:00:00.000Z') },
    maxUploadBytes: 1_000_000,
  });

  return { service, files, directories, blobs, bus, storedFiles, storedDirectories };
}

describe('WarehouseService', () => {
  it('uploads into a folder and publishes domain event', async () => {
    const { service, bus } = createService();
    const created = await service.uploadFile({
      rootFolderIdRaw: 'pictures',
      originalFilename: 'photo.jpg',
      mimeType: 'image/jpeg',
      data: Buffer.from('jpeg'),
      actor,
    });

    expect(created.folderId).toBe('pictures');
    expect(created.directoryId).toBeNull();
    expect(bus.publish).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'harbour.domain.warehouse-file-uploaded' }),
    );
  });

  it('creates a nested directory', async () => {
    const { service } = createService();
    const created = await service.createDirectory({
      rootFolderIdRaw: 'pictures',
      name: 'Vacation',
      actor,
    });

    expect(created.name).toBe('Vacation');
    expect(created.parentId).toBeNull();
  });

  it('rejects deleting a non-empty directory', async () => {
    const directory = {
      id: 'dir-1',
      rootFolderId: 'pictures' as const,
      parentId: null,
      name: 'Trips',
      createdByUserId: 'user-1',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const { service } = createService({
      directories: {
        findById: vi.fn(async (id) => (id === 'dir-1' ? directory : null)),
        countChildren: vi.fn(async () => 1),
      },
    });

    await expect(service.deleteDirectory('dir-1')).rejects.toThrow('Folder must be empty');
  });

  it('moves a file between folders', async () => {
    const { service } = createService();
    const created = await service.uploadFile({
      rootFolderIdRaw: 'pictures',
      originalFilename: 'photo.jpg',
      mimeType: 'image/jpeg',
      data: Buffer.from('jpeg'),
      actor,
    });

    const moved = await service.moveFile({
      fileId: created.id,
      targetRootFolderIdRaw: 'videos',
    });

    expect(moved.folderId).toBe('videos');
  });
});
