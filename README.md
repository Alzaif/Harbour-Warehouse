# harbour-warehouse

Harbour Warehouse is the household **shared media library** for photos, videos, documents, and music on your network.

## Features (MVP)

- Four top-level folders: Pictures, Videos, Documents, Music
- Create, move, and delete **subfolders** inside each section
- Upload, move, and delete files (shared for all users with `app:warehouse`)
- In-browser view and playback (images, video with range streaming, audio, PDF)

## Local development

```bash
npm install
cp config/env.example .env   # optional — defaults work with TRUST_GATEWAY_HEADERS=false
npm run dev
```

- API: http://localhost:3006
- Web: http://localhost:5176 (proxies `/api` to the API)

## Production

Built and deployed via `harbour-infra/compose` as `harbour-warehouse` at `https://warehouse.harbour.local`.

Grant access:

```bash
./harbour-infra/scripts/user-admin.sh users grant-app --email you@harbour.local --app warehouse
```

## Data

SQLite metadata at `WAREHOUSE_DB_PATH`, files under `WAREHOUSE_DATA_DIR/files/{folder}/{directory-or-_root}/`.

## API (folders)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/folders/:folderId/browse?directoryId=` | List subfolders and files at a path |
| POST | `/api/folders/:folderId/directories` | Create a subfolder |
| PATCH | `/api/directories/:id` | Move a subfolder |
| DELETE | `/api/directories/:id` | Delete an empty subfolder |
