import { randomUUID } from 'node:crypto';
import type { User } from '../domain/entities/user.js';
import type { WarehouseDirectory } from '../domain/entities/warehouse-directory.js';
import type { WarehouseFile } from '../domain/entities/warehouse-file.js';
import { warehouseFileUploadedEvent } from '../domain/events/warehouse-file-uploaded.js';
import type { BlobStorePort } from '../domain/ports/blob-store.port.js';
import type { ClockPort } from '../domain/ports/clock.port.js';
import type { DirectoryRepositoryPort } from '../domain/ports/directory-repository.port.js';
import type { FileRepositoryPort } from '../domain/ports/file-repository.port.js';
import type { MessageBusPort } from '../domain/ports/message-bus.port.js';
import {
  isMimeAllowedForFolder,
  parseWarehouseFolderId,
  WAREHOUSE_FOLDER_IDS,
  WAREHOUSE_FOLDERS,
  type WarehouseFolderId,
} from '../domain/value-objects/warehouse-folder.js';
import type { BlobLocation } from '../shared/blob-location.js';
import { NotFoundError, ValidationError } from '../shared/errors.js';
import { sanitizeDirectoryName } from '../shared/sanitize-directory-name.js';
import { sanitizeFilename } from '../shared/sanitize-filename.js';
import { toDirectoryDto } from './mappers/warehouse-directory.mapper.js';
import { toFileDto, toFolderDto } from './mappers/warehouse-file.mapper.js';

export interface WarehouseServiceDeps {
  readonly files: FileRepositoryPort;
  readonly directories: DirectoryRepositoryPort;
  readonly blobs: BlobStorePort;
  readonly clock: ClockPort;
  readonly bus: MessageBusPort;
  readonly maxUploadBytes: number;
}

export class WarehouseService {
  constructor(private readonly deps: WarehouseServiceDeps) {}

  async listFolders() {
    const folders = await Promise.all(
      WAREHOUSE_FOLDER_IDS.map(async (id) => {
        const count = await this.deps.files.countInRootFolder(id);
        return toFolderDto(id, count);
      }),
    );
    return folders;
  }

  async browse(params: { rootFolderIdRaw: string; directoryIdRaw?: string | null }) {
    const rootFolderId = parseWarehouseFolderId(params.rootFolderIdRaw);
    const directoryId = await this.resolveDirectoryId(rootFolderId, params.directoryIdRaw);

    const [directoryRows, fileRows] = await Promise.all([
      this.deps.directories.listChildren(rootFolderId, directoryId),
      this.deps.files.listInDirectory(rootFolderId, directoryId),
    ]);

    const breadcrumbs = await this.buildBreadcrumbs(rootFolderId, directoryId);

    return {
      rootFolderId,
      directoryId,
      breadcrumbs,
      directories: directoryRows.map(toDirectoryDto),
      files: fileRows.map(toFileDto),
    };
  }

  async createDirectory(params: {
    rootFolderIdRaw: string;
    parentDirectoryIdRaw?: string | null;
    name: string;
    actor: User;
  }) {
    const rootFolderId = parseWarehouseFolderId(params.rootFolderIdRaw);
    const parentId = await this.resolveParentDirectoryId(
      rootFolderId,
      params.parentDirectoryIdRaw,
    );

    let name: string;
    try {
      name = sanitizeDirectoryName(params.name);
    } catch {
      throw new ValidationError('Directory name is required');
    }

    const existing = await this.deps.directories.findSiblingByName(
      rootFolderId,
      parentId,
      name,
    );
    if (existing) {
      throw new ValidationError('A folder with this name already exists here');
    }

    const now = this.deps.clock.now();
    const directory: WarehouseDirectory = {
      id: randomUUID(),
      rootFolderId,
      parentId,
      name,
      createdByUserId: params.actor.id,
      createdAt: now,
      updatedAt: now,
    };

    const saved = await this.deps.directories.insert(directory);
    return toDirectoryDto(saved);
  }

  async moveDirectory(params: {
    directoryId: string;
    targetRootFolderIdRaw: string;
    targetParentDirectoryIdRaw?: string | null;
  }) {
    const directory = await this.deps.directories.findById(params.directoryId);
    if (!directory) {
      throw new NotFoundError('Directory not found');
    }

    const targetRootFolderId = parseWarehouseFolderId(params.targetRootFolderIdRaw);
    const targetParentId = await this.resolveParentDirectoryId(
      targetRootFolderId,
      params.targetParentDirectoryIdRaw,
    );

    if (params.directoryId === targetParentId) {
      throw new ValidationError('Cannot move a folder into itself');
    }

    if (targetParentId) {
      const isDescendant = await this.isDescendantOf(
        params.directoryId,
        targetParentId,
      );
      if (isDescendant) {
        throw new ValidationError('Cannot move a folder into its own subfolder');
      }
    }

    if (
      directory.rootFolderId === targetRootFolderId &&
      directory.parentId === targetParentId
    ) {
      return toDirectoryDto(directory);
    }

    const sibling = await this.deps.directories.findSiblingByName(
      targetRootFolderId,
      targetParentId,
      directory.name,
    );
    if (sibling && sibling.id !== directory.id) {
      throw new ValidationError('A folder with this name already exists in the destination');
    }

    const descendants = await this.deps.directories.listDescendants(params.directoryId);
    const directoryIds = [params.directoryId, ...descendants.map((row) => row.id)];
    const filesInTree = await this.deps.files.listByDirectoryIds(directoryIds);

    if (directory.rootFolderId !== targetRootFolderId) {
      await this.deps.directories.updateRootFolderForIds(directoryIds, targetRootFolderId);
      for (const file of filesInTree) {
        await this.moveFileBlob(file, targetRootFolderId, file.directoryId);
        await this.deps.files.updateLocation(
          file.id,
          targetRootFolderId,
          file.directoryId,
          file.storageKey,
        );
      }
    }

    const updated = await this.deps.directories.updateParent(
      params.directoryId,
      targetRootFolderId,
      targetParentId,
    );
    return toDirectoryDto(updated);
  }

  async deleteDirectory(directoryId: string) {
    const directory = await this.deps.directories.findById(directoryId);
    if (!directory) {
      throw new NotFoundError('Directory not found');
    }

    const [childCount, fileCount] = await Promise.all([
      this.deps.directories.countChildren(directoryId),
      this.deps.files.countInDirectory(directoryId),
    ]);

    if (childCount > 0 || fileCount > 0) {
      throw new ValidationError('Folder must be empty before it can be deleted');
    }

    await this.deps.directories.delete(directoryId);
  }

  async uploadFile(params: {
    rootFolderIdRaw: string;
    directoryIdRaw?: string | null;
    originalFilename: string;
    mimeType: string;
    data: Buffer;
    actor: User;
  }) {
    const rootFolderId = parseWarehouseFolderId(params.rootFolderIdRaw);
    const directoryId = await this.resolveDirectoryId(
      rootFolderId,
      params.directoryIdRaw,
    );

    if (params.data.length > this.deps.maxUploadBytes) {
      throw new ValidationError('File exceeds maximum upload size');
    }
    const mimeType = params.mimeType || 'application/octet-stream';
    if (!isMimeAllowedForFolder(rootFolderId, mimeType)) {
      throw new ValidationError(
        `MIME type ${mimeType} is not typical for ${rootFolderId} folder`,
      );
    }

    const displayName = sanitizeFilename(params.originalFilename);
    const storageKey = `${randomUUID()}-${displayName}`;
    await this.deps.blobs.write(
      { rootFolderId, directoryId, storageKey },
      params.data,
    );

    const now = this.deps.clock.now();
    const file: WarehouseFile = {
      id: randomUUID(),
      folderId: rootFolderId,
      directoryId,
      displayName,
      storageKey,
      mimeType,
      sizeBytes: params.data.length,
      uploadedByUserId: params.actor.id,
      createdAt: now,
      updatedAt: now,
    };

    const saved = await this.deps.files.insert(file);
    const domainEvent = warehouseFileUploadedEvent({
      fileId: saved.id,
      folderId: saved.folderId,
      uploadedByUserId: saved.uploadedByUserId,
      occurredAt: now,
    });
    await this.deps.bus.publish(domainEvent);

    return toFileDto(saved);
  }

  async moveFile(params: {
    fileId: string;
    targetRootFolderIdRaw: string;
    targetDirectoryIdRaw?: string | null;
  }) {
    const targetRootFolderId = parseWarehouseFolderId(params.targetRootFolderIdRaw);
    const targetDirectoryId = await this.resolveDirectoryId(
      targetRootFolderId,
      params.targetDirectoryIdRaw,
    );

    const file = await this.deps.files.findById(params.fileId);
    if (!file) {
      throw new NotFoundError('File not found');
    }
    if (file.folderId === targetRootFolderId && file.directoryId === targetDirectoryId) {
      return toFileDto(file);
    }

    await this.moveFileBlob(file, targetRootFolderId, targetDirectoryId);
    const updated = await this.deps.files.updateLocation(
      file.id,
      targetRootFolderId,
      targetDirectoryId,
      file.storageKey,
    );
    return toFileDto(updated);
  }

  async deleteFile(fileId: string) {
    const file = await this.deps.files.findById(fileId);
    if (!file) {
      throw new NotFoundError('File not found');
    }
    await this.deps.blobs.delete(this.fileLocation(file));
    await this.deps.files.delete(file.id);
  }

  async openFileContent(
    fileId: string,
    rangeHeader: string | undefined,
  ): Promise<{
    file: WarehouseFile;
    stream: Awaited<ReturnType<BlobStorePort['openReadStream']>>;
    contentRange?: { start: number; end: number; total: number };
  }> {
    const file = await this.deps.files.findById(fileId);
    if (!file) {
      throw new NotFoundError('File not found');
    }

    const location = this.fileLocation(file);
    const { sizeBytes } = await this.deps.blobs.stat(location);
    const parsed = parseRangeHeader(rangeHeader, sizeBytes);

    const stream = await this.deps.blobs.openReadStream(
      location,
      parsed ? { start: parsed.start, end: parsed.end } : undefined,
    );

    return {
      file,
      stream,
      contentRange: parsed
        ? { start: parsed.start, end: parsed.end, total: sizeBytes }
        : undefined,
    };
  }

  private fileLocation(file: WarehouseFile): BlobLocation {
    return {
      rootFolderId: file.folderId,
      directoryId: file.directoryId,
      storageKey: file.storageKey,
    };
  }

  private async moveFileBlob(
    file: WarehouseFile,
    targetRootFolderId: WarehouseFolderId,
    targetDirectoryId: string | null,
  ) {
    const from = this.fileLocation(file);
    const to: BlobLocation = {
      rootFolderId: targetRootFolderId,
      directoryId: targetDirectoryId,
      storageKey: file.storageKey,
    };
    await this.deps.blobs.move(from, to);
  }

  private async resolveDirectoryId(
    rootFolderId: WarehouseFolderId,
    directoryIdRaw: string | null | undefined,
  ): Promise<string | null> {
    if (!directoryIdRaw) {
      return null;
    }
    const directory = await this.deps.directories.findById(directoryIdRaw);
    if (!directory || directory.rootFolderId !== rootFolderId) {
      throw new NotFoundError('Directory not found');
    }
    return directory.id;
  }

  private async resolveParentDirectoryId(
    rootFolderId: WarehouseFolderId,
    parentDirectoryIdRaw: string | null | undefined,
  ): Promise<string | null> {
    if (!parentDirectoryIdRaw) {
      return null;
    }
    return this.resolveDirectoryId(rootFolderId, parentDirectoryIdRaw);
  }

  private async buildBreadcrumbs(
    rootFolderId: WarehouseFolderId,
    directoryId: string | null,
  ) {
    const rootMeta = WAREHOUSE_FOLDERS.find((folder) => folder.id === rootFolderId)!;
    const breadcrumbs: { id: string | null; name: string }[] = [
      { id: null, name: rootMeta.name },
    ];

    if (!directoryId) {
      return breadcrumbs;
    }

    const chain: WarehouseDirectory[] = [];
    let current = await this.deps.directories.findById(directoryId);
    while (current) {
      chain.unshift(current);
      current = current.parentId
        ? await this.deps.directories.findById(current.parentId)
        : null;
    }

    for (const directory of chain) {
      breadcrumbs.push({ id: directory.id, name: directory.name });
    }

    return breadcrumbs;
  }

  private async isDescendantOf(
    ancestorId: string,
    maybeDescendantId: string,
  ): Promise<boolean> {
    let current = await this.deps.directories.findById(maybeDescendantId);
    while (current) {
      if (current.id === ancestorId) {
        return true;
      }
      current = current.parentId
        ? await this.deps.directories.findById(current.parentId)
        : null;
    }
    return false;
  }
}

function parseRangeHeader(
  header: string | undefined,
  size: number,
): { start: number; end: number } | null {
  if (!header?.startsWith('bytes=')) {
    return null;
  }
  const [startStr, endStr] = header.slice(6).split('-');
  let start = Number(startStr);
  let end = endStr ? Number(endStr) : size - 1;
  if (!Number.isFinite(start) || start < 0) {
    start = 0;
  }
  if (!Number.isFinite(end) || end >= size) {
    end = size - 1;
  }
  if (start > end || size === 0) {
    return null;
  }
  return { start, end };
}

export function folderMeta() {
  return WAREHOUSE_FOLDERS;
}
