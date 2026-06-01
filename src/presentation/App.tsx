import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api/client.js';
import type {
  MoveTarget,
  WarehouseBreadcrumb,
  WarehouseDirectory,
  WarehouseFile,
  WarehouseFolder,
  WarehouseFolderId,
  WarehouseSelection,
} from './api/types.js';
import { BreadcrumbNav } from './components/BreadcrumbNav.js';
import { DirectoryGrid } from './components/DirectoryGrid.js';
import { FileGrid } from './components/FileGrid.js';
import { FilePreview } from './components/FilePreview.js';
import { FolderRail } from './components/FolderRail.js';
import { HarbourAppBar } from './components/HarbourAppBar.js';

const shellUrl = import.meta.env.VITE_HARBOUR_SHELL_URL?.trim() || window.location.origin;
const DEFAULT_FOLDER: WarehouseFolderId = 'pictures';

export function App() {
  const [folders, setFolders] = useState<readonly WarehouseFolder[]>([]);
  const [activeFolder, setActiveFolder] = useState<WarehouseFolderId>(DEFAULT_FOLDER);
  const [currentDirectoryId, setCurrentDirectoryId] = useState<string | null>(null);
  const [breadcrumbs, setBreadcrumbs] = useState<readonly WarehouseBreadcrumb[]>([]);
  const [directories, setDirectories] = useState<readonly WarehouseDirectory[]>([]);
  const [files, setFiles] = useState<readonly WarehouseFile[]>([]);
  const [selection, setSelection] = useState<WarehouseSelection | null>(null);
  const [moveTargets, setMoveTargets] = useState<readonly MoveTarget[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refreshFolders = useCallback(async () => {
    const list = await api.listFolders();
    setFolders(list);
    return list;
  }, []);

  const refreshBrowse = useCallback(
    async (folderId: WarehouseFolderId, directoryId: string | null) => {
      const result = await api.browse(folderId, directoryId);
      setBreadcrumbs(result.breadcrumbs);
      setDirectories(result.directories);
      setFiles(result.files);
      setSelection((current) => {
        if (!current) return null;
        if (current.kind === 'file') {
          return result.files.find((file) => file.id === current.file.id)
            ? current
            : null;
        }
        return result.directories.find((directory) => directory.id === current.directory.id)
          ? current
          : null;
      });
      return result;
    },
    [],
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await refreshFolders();
      await refreshBrowse(activeFolder, currentDirectoryId);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load library');
    } finally {
      setLoading(false);
    }
  }, [activeFolder, currentDirectoryId, refreshBrowse, refreshFolders]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    void refreshBrowse(activeFolder, currentDirectoryId).catch((e) => {
      setError(e instanceof Error ? e.message : 'Failed to load folder');
    });
    setSelection(null);
  }, [activeFolder, currentDirectoryId, refreshBrowse]);

  useEffect(() => {
    if (!selection) {
      setMoveTargets([]);
      return;
    }

    void refreshFolders()
      .then((folderList) =>
        api.listMoveTargets(
          folderList,
          selection.kind === 'directory' ? selection.directory.id : undefined,
        ),
      )
      .then(setMoveTargets)
      .catch(() => setMoveTargets([]));
  }, [selection, refreshFolders]);

  const handleUpload = async (fileList: FileList | null) => {
    if (!fileList?.length) return;
    setUploading(true);
    setError(null);
    try {
      for (const file of [...fileList]) {
        await api.uploadFile(activeFolder, file, currentDirectoryId);
      }
      await refreshFolders();
      await refreshBrowse(activeFolder, currentDirectoryId);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleCreateFolder = async () => {
    const name = window.prompt('New folder name');
    if (!name?.trim()) return;
    setError(null);
    try {
      await api.createDirectory(activeFolder, name, currentDirectoryId);
      await refreshBrowse(activeFolder, currentDirectoryId);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create folder');
    }
  };

  const handleDelete = async () => {
    if (!selection) return;

    const label =
      selection.kind === 'file'
        ? selection.file.displayName
        : selection.directory.name;
    if (!window.confirm(`Delete "${label}"?`)) return;

    setError(null);
    try {
      if (selection.kind === 'file') {
        await api.deleteFile(selection.file.id);
      } else {
        await api.deleteDirectory(selection.directory.id);
      }
      setSelection(null);
      await refreshFolders();
      await refreshBrowse(activeFolder, currentDirectoryId);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed');
    }
  };

  const handleMove = async (target: MoveTarget) => {
    if (!selection) return;

    const currentTarget =
      selection.kind === 'file'
        ? `${selection.file.folderId}:${selection.file.directoryId ?? ''}`
        : `${selection.directory.rootFolderId}:${selection.directory.parentId ?? ''}`;
    const nextTarget = `${target.rootFolderId}:${target.directoryId ?? ''}`;
    if (currentTarget === nextTarget) return;

    setError(null);
    try {
      if (selection.kind === 'file') {
        await api.moveFile(selection.file.id, target.rootFolderId, target.directoryId);
      } else {
        await api.moveDirectory(
          selection.directory.id,
          target.rootFolderId,
          target.directoryId,
        );
      }
      setSelection(null);
      await refreshFolders();
      await refreshBrowse(activeFolder, currentDirectoryId);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Move failed');
    }
  };

  const handleFolderSelect = (folderId: WarehouseFolderId) => {
    setActiveFolder(folderId);
    setCurrentDirectoryId(null);
    setSelection(null);
  };

  const handleNavigate = (directoryId: string | null) => {
    setCurrentDirectoryId(directoryId);
    setSelection(null);
  };

  const selectedFile = selection?.kind === 'file' ? selection.file : null;
  const selectedDirectoryId =
    selection?.kind === 'directory' ? selection.directory.id : null;
  const selectedFileId = selection?.kind === 'file' ? selection.file.id : null;
  const isEmpty = !loading && directories.length === 0 && files.length === 0;

  const filteredMoveTargets = moveTargets.filter((target) => {
    if (!selection) return false;
    if (selection.kind === 'file') {
      return !(
        target.rootFolderId === selection.file.folderId &&
        target.directoryId === selection.file.directoryId
      );
    }
    return !(
      target.rootFolderId === selection.directory.rootFolderId &&
      target.directoryId === selection.directory.parentId
    );
  });

  return (
    <div className="warehouse-app">
      <HarbourAppBar homeUrl={shellUrl} appName="Warehouse" />
      {error ? (
        <div className="warehouse-error" role="alert">
          {error}
        </div>
      ) : null}
      <div className="warehouse-body">
        <FolderRail
          folders={folders}
          activeId={activeFolder}
          onSelect={handleFolderSelect}
        />
        <div className="warehouse-main">
          <div className="warehouse-toolbar">
            <div className="warehouse-toolbar__heading">
              <BreadcrumbNav breadcrumbs={breadcrumbs} onNavigate={handleNavigate} />
            </div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="warehouse-hidden-input"
              onChange={(e) => void handleUpload(e.target.files)}
            />
            <button
              type="button"
              className="warehouse-btn"
              onClick={() => void handleCreateFolder()}
            >
              New folder
            </button>
            <button
              type="button"
              className="warehouse-btn warehouse-btn--primary"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading ? 'Uploading…' : 'Upload'}
            </button>
            {selection && filteredMoveTargets.length > 0 ? (
              <label className="warehouse-btn">
                Move to
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const index = Number(e.target.value);
                    const target = filteredMoveTargets[index];
                    if (target) void handleMove(target);
                    e.target.value = '';
                  }}
                  style={{ marginLeft: '0.375rem' }}
                >
                  <option value="">Choose…</option>
                  {filteredMoveTargets.map((target, index) => (
                    <option key={`${target.rootFolderId}:${target.directoryId ?? 'root'}`} value={index}>
                      {target.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <button
              type="button"
              className="warehouse-btn warehouse-btn--danger"
              disabled={!selection}
              onClick={() => void handleDelete()}
            >
              Delete
            </button>
          </div>
          <div className="warehouse-content">
            <div className="warehouse-files">
              {loading ? (
                <p className="warehouse-empty">Loading…</p>
              ) : isEmpty ? (
                <p className="warehouse-empty">
                  This folder is empty. Create a subfolder or upload files to get started.
                </p>
              ) : (
                <>
                  <DirectoryGrid
                    directories={directories}
                    selectedId={selectedDirectoryId}
                    onSelect={(directory) =>
                      setSelection({ kind: 'directory', directory })
                    }
                    onOpen={(directory) => handleNavigate(directory.id)}
                  />
                  <FileGrid
                    files={files}
                    selectedId={selectedFileId}
                    onSelect={(file) => setSelection({ kind: 'file', file })}
                  />
                </>
              )}
            </div>
            {selectedFile ? <FilePreview file={selectedFile} /> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
