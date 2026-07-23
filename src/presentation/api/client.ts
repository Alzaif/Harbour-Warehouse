import type {
  MoveTarget,
  WarehouseBrowseResult,
  WarehouseDirectory,
  WarehouseFile,
  WarehouseFolder,
  WarehouseFolderId,
} from './types.js';
import { apiUrl } from './app-path.js';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(path), {
    ...init,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `Request failed (${response.status})`);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

function browseQuery(directoryId: string | null): string {
  return directoryId ? `?directoryId=${encodeURIComponent(directoryId)}` : '';
}

export const api = {
  listFolders(): Promise<readonly WarehouseFolder[]> {
    return request('/api/folders');
  },

  browse(folderId: WarehouseFolderId, directoryId: string | null): Promise<WarehouseBrowseResult> {
    return request(`/api/folders/${folderId}/browse${browseQuery(directoryId)}`);
  },

  createDirectory(
    folderId: WarehouseFolderId,
    name: string,
    parentDirectoryId: string | null,
  ): Promise<WarehouseDirectory> {
    return request(`/api/folders/${folderId}/directories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, parentDirectoryId }),
    });
  },

  moveDirectory(
    directoryId: string,
    rootFolderId: WarehouseFolderId,
    parentDirectoryId: string | null,
  ): Promise<WarehouseDirectory> {
    return request(`/api/directories/${directoryId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rootFolderId, parentDirectoryId }),
    });
  },

  deleteDirectory(directoryId: string): Promise<void> {
    return request(`/api/directories/${directoryId}`, { method: 'DELETE' });
  },

  uploadFile(
    folderId: WarehouseFolderId,
    file: File,
    directoryId: string | null,
  ): Promise<WarehouseFile> {
    const form = new FormData();
    form.append('file', file);
    return request(`/api/folders/${folderId}/files${browseQuery(directoryId)}`, {
      method: 'POST',
      body: form,
    });
  },

  moveFile(
    fileId: string,
    folderId: WarehouseFolderId,
    directoryId: string | null,
  ): Promise<WarehouseFile> {
    return request(`/api/files/${fileId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folderId, directoryId }),
    });
  },

  deleteFile(fileId: string): Promise<void> {
    return request(`/api/files/${fileId}`, { method: 'DELETE' });
  },

  contentUrl(fileId: string): string {
    return apiUrl(`/api/files/${fileId}/content`);
  },

  async listMoveTargets(
    folders: readonly WarehouseFolder[],
    excludeDirectoryId?: string,
  ): Promise<readonly MoveTarget[]> {
    const targets: MoveTarget[] = [];

    for (const folder of folders) {
      targets.push({
        rootFolderId: folder.id,
        rootFolderName: folder.name,
        directoryId: null,
        label: folder.name,
      });

      const queue: { directoryId: string | null; prefix: string }[] = [
        { directoryId: null, prefix: folder.name },
      ];

      while (queue.length > 0) {
        const current = queue.shift()!;
        const browse = await this.browse(folder.id, current.directoryId);
        for (const directory of browse.directories) {
          if (directory.id === excludeDirectoryId) {
            continue;
          }
          const label = `${current.prefix} / ${directory.name}`;
          targets.push({
            rootFolderId: folder.id,
            rootFolderName: folder.name,
            directoryId: directory.id,
            label,
          });
          queue.push({ directoryId: directory.id, prefix: label });
        }
      }
    }

    return targets;
  },
};
