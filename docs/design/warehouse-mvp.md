# Harbour Warehouse MVP

**Scope:** household-shared library at `warehouse.harbour.local`.

## Sharing model

One library for the home. Any user with `app:warehouse` can list, upload, move, and delete files. `uploadedByUserId` is stored for audit only.

## Folders

| Id | Purpose |
|----|---------|
| `pictures` | Images (`image/*`) |
| `videos` | Video (`video/*`), streamed with HTTP Range |
| `documents` | PDF and common document MIME types |
| `music` | Audio (`audio/*`) |

Each section supports **nested subfolders**. Users can create, move, and delete subfolders; delete requires the folder to be empty (no files or child folders). Files upload into the current path (section root or a subfolder).

## API

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/folders` | Section list + file counts |
| GET | `/api/folders/:folderId/browse?directoryId=` | Subfolders + files at path |
| POST | `/api/folders/:folderId/directories` | Create subfolder (`{ name, parentDirectoryId? }`) |
| PATCH | `/api/directories/:id` | Move subfolder (`{ rootFolderId, parentDirectoryId? }`) |
| DELETE | `/api/directories/:id` | Delete empty subfolder |
| GET | `/api/folders/:folderId/files?directoryId=` | List files at path (browse alias) |
| POST | `/api/folders/:folderId/files?directoryId=` | Multipart upload |
| PATCH | `/api/files/:id` | Move (`{ folderId, directoryId? }`) |
| DELETE | `/api/files/:id` | Delete file + blob |
| GET | `/api/files/:id/content` | Stream content (`Accept-Ranges` for media) |

## Events

Domain: `harbour.domain.warehouse-file-uploaded`  
Contract: `harbour.warehouse.file-uploaded.v1` (no consumers in MVP).

## Limits

- `MAX_UPLOAD_BYTES` default 500MB (nginx `client_max_body_size 500m` in container)
