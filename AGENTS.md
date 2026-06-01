# harbour-warehouse — agent notes

Household-shared media library satellite. Hexagonal layout matches `harbour-notes`.

## Boundaries

- **Domain** — folders, files, ports; no HTTP/SQLite imports
- **Application** — `WarehouseService` orchestration
- **Infrastructure** — SQLite, local filesystem blobs, Hono HTTP
- **Presentation** — React SPA only

## Auth

Traefik ForwardAuth → `X-Harbour-*` headers. Middleware requires `app:warehouse`. All granted users share one library (no per-user file ACL in MVP).

## Storage

`{WAREHOUSE_DATA_DIR}/files/{pictures|videos|documents|music}/{uuid}-{filename}`

Serve bytes only via `GET /api/files/:id/content` (never expose `/data` statically).
