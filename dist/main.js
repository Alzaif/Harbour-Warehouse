var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/main.ts
import { serve } from "@hono/node-server";

// src/bootstrap/create-warehouse-dependencies.ts
import { mkdir as mkdir2 } from "node:fs/promises";
import { dirname } from "node:path";

// src/application/warehouse-service.ts
import { randomUUID } from "node:crypto";

// src/domain/events/warehouse-file-uploaded.ts
function warehouseFileUploadedEvent(params) {
  return {
    type: "harbour.domain.warehouse-file-uploaded",
    fileId: params.fileId,
    folderId: params.folderId,
    uploadedByUserId: params.uploadedByUserId,
    occurredAt: params.occurredAt.toISOString()
  };
}

// src/shared/errors.ts
var NotFoundError = class extends Error {
  constructor(message = "Not found") {
    super(message);
    this.name = "NotFoundError";
  }
};
var ValidationError = class extends Error {
  constructor(message = "Validation failed") {
    super(message);
    this.name = "ValidationError";
  }
};
var ForbiddenError = class extends Error {
  constructor(message = "Forbidden") {
    super(message);
    this.name = "ForbiddenError";
  }
};
var UnauthorizedError = class extends Error {
  constructor(message = "Unauthorized") {
    super(message);
    this.name = "UnauthorizedError";
  }
};

// src/domain/value-objects/warehouse-folder.ts
var WAREHOUSE_FOLDER_IDS = [
  "pictures",
  "videos",
  "documents",
  "music"
];
var WAREHOUSE_FOLDERS = [
  { id: "pictures", name: "Pictures", description: "Photos and images" },
  { id: "videos", name: "Videos", description: "Video files" },
  { id: "documents", name: "Documents", description: "PDFs and documents" },
  { id: "music", name: "Music", description: "Audio files" }
];
function parseWarehouseFolderId(value) {
  if (WAREHOUSE_FOLDER_IDS.includes(value)) {
    return value;
  }
  throw new ValidationError(`Unknown folder: ${value}`);
}
var FOLDER_MIME_HINTS = {
  pictures: ["image/"],
  videos: ["video/"],
  documents: ["application/pdf", "text/", "application/msword", "application/vnd."],
  music: ["audio/"]
};
function isMimeAllowedForFolder(folderId, mimeType) {
  const hints = FOLDER_MIME_HINTS[folderId];
  const lower = mimeType.toLowerCase();
  return hints.some((hint) => lower.startsWith(hint));
}

// src/shared/sanitize-directory-name.ts
var UNSAFE = /[/\\<>:"|?*\x00-\x1f]/g;
function sanitizeDirectoryName(name) {
  const base = name.replace(UNSAFE, "_").trim();
  if (!base) {
    throw new Error("Directory name is required");
  }
  return base.slice(0, 200);
}

// src/shared/sanitize-filename.ts
var UNSAFE2 = /[/\\<>:"|?*\x00-\x1f]/g;
function sanitizeFilename(name) {
  const base = name.replace(UNSAFE2, "_").trim() || "file";
  return base.slice(0, 200);
}

// src/application/mappers/warehouse-directory.mapper.ts
function toDirectoryDto(directory) {
  return {
    id: directory.id,
    rootFolderId: directory.rootFolderId,
    parentId: directory.parentId,
    name: directory.name,
    createdByUserId: directory.createdByUserId,
    createdAt: directory.createdAt.toISOString(),
    updatedAt: directory.updatedAt.toISOString()
  };
}

// src/application/mappers/warehouse-file.mapper.ts
function toFileDto(file) {
  return {
    id: file.id,
    folderId: file.folderId,
    directoryId: file.directoryId,
    displayName: file.displayName,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    uploadedByUserId: file.uploadedByUserId,
    createdAt: file.createdAt.toISOString(),
    updatedAt: file.updatedAt.toISOString()
  };
}
function toFolderDto(id, itemCount) {
  const meta = WAREHOUSE_FOLDERS.find((f) => f.id === id);
  return {
    id: meta.id,
    name: meta.name,
    description: meta.description,
    itemCount
  };
}

// src/application/warehouse-service.ts
var WarehouseService = class {
  constructor(deps2) {
    this.deps = deps2;
  }
  async listFolders() {
    const folders = await Promise.all(
      WAREHOUSE_FOLDER_IDS.map(async (id) => {
        const count3 = await this.deps.files.countInRootFolder(id);
        return toFolderDto(id, count3);
      })
    );
    return folders;
  }
  async browse(params) {
    const rootFolderId = parseWarehouseFolderId(params.rootFolderIdRaw);
    const directoryId = await this.resolveDirectoryId(rootFolderId, params.directoryIdRaw);
    const [directoryRows, fileRows] = await Promise.all([
      this.deps.directories.listChildren(rootFolderId, directoryId),
      this.deps.files.listInDirectory(rootFolderId, directoryId)
    ]);
    const breadcrumbs = await this.buildBreadcrumbs(rootFolderId, directoryId);
    return {
      rootFolderId,
      directoryId,
      breadcrumbs,
      directories: directoryRows.map(toDirectoryDto),
      files: fileRows.map(toFileDto)
    };
  }
  async createDirectory(params) {
    const rootFolderId = parseWarehouseFolderId(params.rootFolderIdRaw);
    const parentId = await this.resolveParentDirectoryId(
      rootFolderId,
      params.parentDirectoryIdRaw
    );
    let name;
    try {
      name = sanitizeDirectoryName(params.name);
    } catch {
      throw new ValidationError("Directory name is required");
    }
    const existing = await this.deps.directories.findSiblingByName(
      rootFolderId,
      parentId,
      name
    );
    if (existing) {
      throw new ValidationError("A folder with this name already exists here");
    }
    const now = this.deps.clock.now();
    const directory = {
      id: randomUUID(),
      rootFolderId,
      parentId,
      name,
      createdByUserId: params.actor.id,
      createdAt: now,
      updatedAt: now
    };
    const saved = await this.deps.directories.insert(directory);
    return toDirectoryDto(saved);
  }
  async moveDirectory(params) {
    const directory = await this.deps.directories.findById(params.directoryId);
    if (!directory) {
      throw new NotFoundError("Directory not found");
    }
    const targetRootFolderId = parseWarehouseFolderId(params.targetRootFolderIdRaw);
    const targetParentId = await this.resolveParentDirectoryId(
      targetRootFolderId,
      params.targetParentDirectoryIdRaw
    );
    if (params.directoryId === targetParentId) {
      throw new ValidationError("Cannot move a folder into itself");
    }
    if (targetParentId) {
      const isDescendant = await this.isDescendantOf(
        params.directoryId,
        targetParentId
      );
      if (isDescendant) {
        throw new ValidationError("Cannot move a folder into its own subfolder");
      }
    }
    if (directory.rootFolderId === targetRootFolderId && directory.parentId === targetParentId) {
      return toDirectoryDto(directory);
    }
    const sibling = await this.deps.directories.findSiblingByName(
      targetRootFolderId,
      targetParentId,
      directory.name
    );
    if (sibling && sibling.id !== directory.id) {
      throw new ValidationError("A folder with this name already exists in the destination");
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
          file.storageKey
        );
      }
    }
    const updated = await this.deps.directories.updateParent(
      params.directoryId,
      targetRootFolderId,
      targetParentId
    );
    return toDirectoryDto(updated);
  }
  async deleteDirectory(directoryId) {
    const directory = await this.deps.directories.findById(directoryId);
    if (!directory) {
      throw new NotFoundError("Directory not found");
    }
    const [childCount, fileCount] = await Promise.all([
      this.deps.directories.countChildren(directoryId),
      this.deps.files.countInDirectory(directoryId)
    ]);
    if (childCount > 0 || fileCount > 0) {
      throw new ValidationError("Folder must be empty before it can be deleted");
    }
    await this.deps.directories.delete(directoryId);
  }
  async uploadFile(params) {
    const rootFolderId = parseWarehouseFolderId(params.rootFolderIdRaw);
    const directoryId = await this.resolveDirectoryId(
      rootFolderId,
      params.directoryIdRaw
    );
    if (params.data.length > this.deps.maxUploadBytes) {
      throw new ValidationError("File exceeds maximum upload size");
    }
    const mimeType = params.mimeType || "application/octet-stream";
    if (!isMimeAllowedForFolder(rootFolderId, mimeType)) {
      throw new ValidationError(
        `MIME type ${mimeType} is not typical for ${rootFolderId} folder`
      );
    }
    const displayName = sanitizeFilename(params.originalFilename);
    const storageKey = `${randomUUID()}-${displayName}`;
    await this.deps.blobs.write(
      { rootFolderId, directoryId, storageKey },
      params.data
    );
    const now = this.deps.clock.now();
    const file = {
      id: randomUUID(),
      folderId: rootFolderId,
      directoryId,
      displayName,
      storageKey,
      mimeType,
      sizeBytes: params.data.length,
      uploadedByUserId: params.actor.id,
      createdAt: now,
      updatedAt: now
    };
    const saved = await this.deps.files.insert(file);
    const domainEvent = warehouseFileUploadedEvent({
      fileId: saved.id,
      folderId: saved.folderId,
      uploadedByUserId: saved.uploadedByUserId,
      occurredAt: now
    });
    await this.deps.bus.publish(domainEvent);
    return toFileDto(saved);
  }
  async moveFile(params) {
    const targetRootFolderId = parseWarehouseFolderId(params.targetRootFolderIdRaw);
    const targetDirectoryId = await this.resolveDirectoryId(
      targetRootFolderId,
      params.targetDirectoryIdRaw
    );
    const file = await this.deps.files.findById(params.fileId);
    if (!file) {
      throw new NotFoundError("File not found");
    }
    if (file.folderId === targetRootFolderId && file.directoryId === targetDirectoryId) {
      return toFileDto(file);
    }
    await this.moveFileBlob(file, targetRootFolderId, targetDirectoryId);
    const updated = await this.deps.files.updateLocation(
      file.id,
      targetRootFolderId,
      targetDirectoryId,
      file.storageKey
    );
    return toFileDto(updated);
  }
  async deleteFile(fileId) {
    const file = await this.deps.files.findById(fileId);
    if (!file) {
      throw new NotFoundError("File not found");
    }
    await this.deps.blobs.delete(this.fileLocation(file));
    await this.deps.files.delete(file.id);
  }
  async openFileContent(fileId, rangeHeader) {
    const file = await this.deps.files.findById(fileId);
    if (!file) {
      throw new NotFoundError("File not found");
    }
    const location = this.fileLocation(file);
    const { sizeBytes } = await this.deps.blobs.stat(location);
    const parsed = parseRangeHeader(rangeHeader, sizeBytes);
    const stream = await this.deps.blobs.openReadStream(
      location,
      parsed ? { start: parsed.start, end: parsed.end } : void 0
    );
    return {
      file,
      stream,
      contentRange: parsed ? { start: parsed.start, end: parsed.end, total: sizeBytes } : void 0
    };
  }
  fileLocation(file) {
    return {
      rootFolderId: file.folderId,
      directoryId: file.directoryId,
      storageKey: file.storageKey
    };
  }
  async moveFileBlob(file, targetRootFolderId, targetDirectoryId) {
    const from = this.fileLocation(file);
    const to = {
      rootFolderId: targetRootFolderId,
      directoryId: targetDirectoryId,
      storageKey: file.storageKey
    };
    await this.deps.blobs.move(from, to);
  }
  async resolveDirectoryId(rootFolderId, directoryIdRaw) {
    if (!directoryIdRaw) {
      return null;
    }
    const directory = await this.deps.directories.findById(directoryIdRaw);
    if (!directory || directory.rootFolderId !== rootFolderId) {
      throw new NotFoundError("Directory not found");
    }
    return directory.id;
  }
  async resolveParentDirectoryId(rootFolderId, parentDirectoryIdRaw) {
    if (!parentDirectoryIdRaw) {
      return null;
    }
    return this.resolveDirectoryId(rootFolderId, parentDirectoryIdRaw);
  }
  async buildBreadcrumbs(rootFolderId, directoryId) {
    const rootMeta = WAREHOUSE_FOLDERS.find((folder) => folder.id === rootFolderId);
    const breadcrumbs = [
      { id: null, name: rootMeta.name }
    ];
    if (!directoryId) {
      return breadcrumbs;
    }
    const chain = [];
    let current = await this.deps.directories.findById(directoryId);
    while (current) {
      chain.unshift(current);
      current = current.parentId ? await this.deps.directories.findById(current.parentId) : null;
    }
    for (const directory of chain) {
      breadcrumbs.push({ id: directory.id, name: directory.name });
    }
    return breadcrumbs;
  }
  async isDescendantOf(ancestorId, maybeDescendantId) {
    let current = await this.deps.directories.findById(maybeDescendantId);
    while (current) {
      if (current.id === ancestorId) {
        return true;
      }
      current = current.parentId ? await this.deps.directories.findById(current.parentId) : null;
    }
    return false;
  }
};
function parseRangeHeader(header, size) {
  if (!header?.startsWith("bytes=")) {
    return null;
  }
  const [startStr, endStr] = header.slice(6).split("-");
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

// src/infrastructure/adapters/system-clock.ts
var SystemClock = class {
  now() {
    return /* @__PURE__ */ new Date();
  }
};

// src/infrastructure/config/load-config.ts
import { z } from "zod";
var configSchema = z.object({
  PORT: z.coerce.number().default(3006),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  DB_PATH: z.string().default("./data/warehouse.db"),
  DATA_DIR: z.string().default("./data"),
  TRUST_GATEWAY_HEADERS: z.enum(["true", "false"]).default("true").transform((v) => v === "true"),
  DEV_USER_ID: z.string().optional(),
  DEV_USER_EMAIL: z.string().email().optional(),
  DEV_USER_DISPLAY_NAME: z.string().optional(),
  MAX_UPLOAD_BYTES: z.coerce.number().default(524288e3),
  PACKAGE_NAME: z.string().default("harbour-warehouse"),
  PACKAGE_VERSION: z.string().default("0.1.0")
});
function loadConfig(env = process.env) {
  return configSchema.parse({
    PORT: env.PORT,
    NODE_ENV: env.NODE_ENV,
    DB_PATH: env.WAREHOUSE_DB_PATH ?? env.DB_PATH,
    DATA_DIR: env.WAREHOUSE_DATA_DIR ?? env.DATA_DIR,
    TRUST_GATEWAY_HEADERS: env.TRUST_GATEWAY_HEADERS,
    DEV_USER_ID: env.DEV_USER_ID,
    DEV_USER_EMAIL: env.DEV_USER_EMAIL,
    DEV_USER_DISPLAY_NAME: env.DEV_USER_DISPLAY_NAME,
    MAX_UPLOAD_BYTES: env.MAX_UPLOAD_BYTES,
    PACKAGE_NAME: env.PACKAGE_NAME,
    PACKAGE_VERSION: env.npm_package_version ?? env.PACKAGE_VERSION
  });
}

// src/infrastructure/persistence/create-database.ts
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";

// src/infrastructure/persistence/migrate.ts
function migrate(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      display_name TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS directories (
      id TEXT PRIMARY KEY,
      root_folder_id TEXT NOT NULL,
      parent_id TEXT,
      name TEXT NOT NULL,
      created_by_user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (parent_id) REFERENCES directories(id)
    );
    CREATE INDEX IF NOT EXISTS directories_root_parent_idx
      ON directories(root_folder_id, parent_id);
    CREATE TABLE IF NOT EXISTS files (
      id TEXT PRIMARY KEY,
      folder_id TEXT NOT NULL,
      directory_id TEXT,
      display_name TEXT NOT NULL,
      storage_key TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      uploaded_by_user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (directory_id) REFERENCES directories(id)
    );
    CREATE INDEX IF NOT EXISTS files_folder_id_idx ON files(folder_id);
    CREATE INDEX IF NOT EXISTS files_directory_id_idx ON files(directory_id);
  `);
  const columns = db.prepare(`PRAGMA table_info(files)`).all();
  if (!columns.some((column) => column.name === "directory_id")) {
    db.exec(`ALTER TABLE files ADD COLUMN directory_id TEXT REFERENCES directories(id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS files_directory_id_idx ON files(directory_id)`);
  }
}

// src/infrastructure/persistence/schema.ts
var schema_exports = {};
__export(schema_exports, {
  directories: () => directories,
  files: () => files,
  users: () => users
});
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
var users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  displayName: text("display_name"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull()
});
var directories = sqliteTable("directories", {
  id: text("id").primaryKey(),
  rootFolderId: text("root_folder_id").notNull(),
  parentId: text("parent_id"),
  name: text("name").notNull(),
  createdByUserId: text("created_by_user_id").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull()
});
var files = sqliteTable("files", {
  id: text("id").primaryKey(),
  folderId: text("folder_id").notNull(),
  directoryId: text("directory_id"),
  displayName: text("display_name").notNull(),
  storageKey: text("storage_key").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  uploadedByUserId: text("uploaded_by_user_id").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull()
});

// src/infrastructure/persistence/create-database.ts
function createDatabase(dbPath) {
  const sqlite = new Database(dbPath);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  migrate(sqlite);
  const db = drizzle(sqlite, { schema: schema_exports });
  return { sqlite, db };
}

// src/infrastructure/persistence/sqlite-directory-repository.ts
import { and, asc, count, eq, inArray, isNull } from "drizzle-orm";
function mapRow(row) {
  return {
    id: row.id,
    rootFolderId: row.rootFolderId,
    parentId: row.parentId,
    name: row.name,
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}
var SqliteDirectoryRepository = class {
  constructor(db) {
    this.db = db;
  }
  async insert(directory) {
    await this.db.insert(directories).values({
      id: directory.id,
      rootFolderId: directory.rootFolderId,
      parentId: directory.parentId,
      name: directory.name,
      createdByUserId: directory.createdByUserId,
      createdAt: directory.createdAt,
      updatedAt: directory.updatedAt
    });
    return directory;
  }
  async findById(id) {
    const rows = await this.db.select().from(directories).where(eq(directories.id, id)).limit(1);
    return rows[0] ? mapRow(rows[0]) : null;
  }
  async listChildren(rootFolderId, parentId) {
    const condition = parentId === null ? and(eq(directories.rootFolderId, rootFolderId), isNull(directories.parentId)) : and(eq(directories.rootFolderId, rootFolderId), eq(directories.parentId, parentId));
    const rows = await this.db.select().from(directories).where(condition).orderBy(asc(directories.name));
    return rows.map(mapRow);
  }
  async findSiblingByName(rootFolderId, parentId, name) {
    const condition = parentId === null ? and(
      eq(directories.rootFolderId, rootFolderId),
      isNull(directories.parentId),
      eq(directories.name, name)
    ) : and(
      eq(directories.rootFolderId, rootFolderId),
      eq(directories.parentId, parentId),
      eq(directories.name, name)
    );
    const rows = await this.db.select().from(directories).where(condition).limit(1);
    return rows[0] ? mapRow(rows[0]) : null;
  }
  async updateParent(id, rootFolderId, parentId) {
    const existing = await this.findById(id);
    if (!existing) {
      throw new NotFoundError("Directory not found");
    }
    const updatedAt = /* @__PURE__ */ new Date();
    await this.db.update(directories).set({ rootFolderId, parentId, updatedAt }).where(eq(directories.id, id));
    return { ...existing, rootFolderId, parentId, updatedAt };
  }
  async updateRootFolderForIds(ids, rootFolderId) {
    if (ids.length === 0) {
      return;
    }
    const updatedAt = /* @__PURE__ */ new Date();
    await this.db.update(directories).set({ rootFolderId, updatedAt }).where(inArray(directories.id, [...ids]));
  }
  async delete(id) {
    await this.db.delete(directories).where(eq(directories.id, id));
  }
  async listDescendants(rootDirectoryId) {
    const collected = [];
    let frontier = [rootDirectoryId];
    while (frontier.length > 0) {
      const rows = await this.db.select().from(directories).where(inArray(directories.parentId, frontier)).orderBy(asc(directories.name));
      const children = rows.map(mapRow);
      collected.push(...children);
      frontier = children.map((child) => child.id);
    }
    return collected;
  }
  async countChildren(directoryId) {
    const rows = await this.db.select({ value: count() }).from(directories).where(eq(directories.parentId, directoryId));
    return Number(rows[0]?.value ?? 0);
  }
};

// src/infrastructure/persistence/sqlite-file-repository.ts
import { and as and2, asc as asc2, count as count2, eq as eq2, inArray as inArray2, isNull as isNull2 } from "drizzle-orm";
function mapRow2(row) {
  return {
    id: row.id,
    folderId: row.folderId,
    directoryId: row.directoryId,
    displayName: row.displayName,
    storageKey: row.storageKey,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    uploadedByUserId: row.uploadedByUserId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}
var SqliteFileRepository = class {
  constructor(db) {
    this.db = db;
  }
  async insert(file) {
    await this.db.insert(files).values({
      id: file.id,
      folderId: file.folderId,
      directoryId: file.directoryId,
      displayName: file.displayName,
      storageKey: file.storageKey,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
      uploadedByUserId: file.uploadedByUserId,
      createdAt: file.createdAt,
      updatedAt: file.updatedAt
    });
    return file;
  }
  async findById(id) {
    const rows = await this.db.select().from(files).where(eq2(files.id, id)).limit(1);
    return rows[0] ? mapRow2(rows[0]) : null;
  }
  async listInDirectory(rootFolderId, directoryId) {
    const condition = directoryId === null ? and2(eq2(files.folderId, rootFolderId), isNull2(files.directoryId)) : and2(eq2(files.folderId, rootFolderId), eq2(files.directoryId, directoryId));
    const rows = await this.db.select().from(files).where(condition).orderBy(asc2(files.displayName));
    return rows.map(mapRow2);
  }
  async countInRootFolder(rootFolderId) {
    const rows = await this.db.select({ value: count2() }).from(files).where(eq2(files.folderId, rootFolderId));
    return Number(rows[0]?.value ?? 0);
  }
  async countInDirectory(directoryId) {
    const rows = await this.db.select({ value: count2() }).from(files).where(eq2(files.directoryId, directoryId));
    return Number(rows[0]?.value ?? 0);
  }
  async updateLocation(id, rootFolderId, directoryId, storageKey) {
    const existing = await this.findById(id);
    if (!existing) {
      throw new NotFoundError("File not found");
    }
    const updatedAt = /* @__PURE__ */ new Date();
    await this.db.update(files).set({ folderId: rootFolderId, directoryId, storageKey, updatedAt }).where(eq2(files.id, id));
    return { ...existing, folderId: rootFolderId, directoryId, storageKey, updatedAt };
  }
  async delete(id) {
    await this.db.delete(files).where(eq2(files.id, id));
  }
  async listByDirectoryIds(directoryIds) {
    if (directoryIds.length === 0) {
      return [];
    }
    const rows = await this.db.select().from(files).where(inArray2(files.directoryId, [...directoryIds]));
    return rows.map(mapRow2);
  }
};

// src/infrastructure/persistence/sqlite-user-repository.ts
import { eq as eq3 } from "drizzle-orm";
function mapRow3(row) {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}
var SqliteUserRepository = class {
  constructor(db, clock) {
    this.db = db;
    this.clock = clock;
  }
  async upsertFromGateway(params) {
    const existing = await this.db.select().from(users).where(eq3(users.id, params.id)).limit(1);
    const now = this.clock.now();
    if (existing[0]) {
      await this.db.update(users).set({
        email: params.email,
        displayName: params.displayName ?? null,
        updatedAt: now
      }).where(eq3(users.id, params.id));
    } else {
      await this.db.insert(users).values({
        id: params.id,
        email: params.email,
        displayName: params.displayName ?? null,
        createdAt: now,
        updatedAt: now
      });
    }
    const rows = await this.db.select().from(users).where(eq3(users.id, params.id)).limit(1);
    return mapRow3(rows[0]);
  }
};

// src/infrastructure/messaging/in-memory-message-bus.ts
var InMemoryMessageBus = class {
  handlers = /* @__PURE__ */ new Map();
  async publish(message) {
    const set = this.handlers.get(message.type);
    if (!set) return;
    await Promise.all([...set].map((h) => h(message)));
  }
};

// src/infrastructure/storage/local-filesystem-blob-store.ts
import { createReadStream } from "node:fs";
import { mkdir, rename, stat, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

// src/shared/blob-location.ts
function directorySegment(directoryId) {
  return directoryId ?? "_root";
}

// src/infrastructure/storage/local-filesystem-blob-store.ts
var LocalFilesystemBlobStore = class {
  constructor(dataDir) {
    this.dataDir = dataDir;
  }
  modernPath(location) {
    return join(
      this.dataDir,
      "files",
      location.rootFolderId,
      directorySegment(location.directoryId),
      location.storageKey
    );
  }
  legacyPath(location) {
    return join(this.dataDir, "files", location.rootFolderId, location.storageKey);
  }
  async resolveExistingPath(location) {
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
        throw new NotFoundError("Blob not found");
      }
    }
  }
  async write(location, data) {
    const path = this.modernPath(location);
    await mkdir(join(path, ".."), { recursive: true });
    await writeFile(path, data);
  }
  async move(from, to) {
    const sourcePath = await this.resolveExistingPath(from);
    const destPath = this.modernPath(to);
    await mkdir(join(destPath, ".."), { recursive: true });
    await rename(sourcePath, destPath);
  }
  async delete(location) {
    for (const path of [this.modernPath(location), this.legacyPath(location)]) {
      try {
        await unlink(path);
        return;
      } catch {
      }
    }
  }
  async stat(location) {
    const path = await this.resolveExistingPath(location);
    const info = await stat(path);
    return { sizeBytes: info.size };
  }
  async openReadStream(location, range) {
    const path = await this.resolveExistingPath(location);
    const info = await stat(path);
    const stream = createReadStream(path, range ? { start: range.start, end: range.end } : {});
    return { stream, sizeBytes: info.size };
  }
};

// src/bootstrap/create-warehouse-dependencies.ts
async function createWarehouseDependencies(env = process.env) {
  const config = loadConfig(env);
  await mkdir2(config.DATA_DIR, { recursive: true });
  await mkdir2(dirname(config.DB_PATH), { recursive: true });
  const { db } = createDatabase(config.DB_PATH);
  const clock = new SystemClock();
  const users2 = new SqliteUserRepository(db, clock);
  const files2 = new SqliteFileRepository(db);
  const directories2 = new SqliteDirectoryRepository(db);
  const blobs = new LocalFilesystemBlobStore(config.DATA_DIR);
  const bus = new InMemoryMessageBus();
  const warehouse = new WarehouseService({
    files: files2,
    directories: directories2,
    blobs,
    clock,
    bus,
    maxUploadBytes: config.MAX_UPLOAD_BYTES
  });
  return { config, users: users2, warehouse };
}

// src/infrastructure/http/app.ts
import { Readable } from "node:stream";
import { Hono } from "hono";

// src/infrastructure/http/gateway-identity.ts
import { createMiddleware } from "hono/factory";

// src/contracts/gateway-headers.v1.ts
var GATEWAY_HEADERS = {
  userId: "X-Harbour-User-Id",
  email: "X-Harbour-Email",
  scopes: "X-Harbour-Scopes",
  displayName: "X-Harbour-Display-Name"
};

// src/infrastructure/http/gateway-identity.ts
function createGatewayIdentityMiddleware(config, users2) {
  return createMiddleware(async (c, next) => {
    let userId;
    let email;
    let displayName;
    if (config.TRUST_GATEWAY_HEADERS) {
      userId = c.req.header(GATEWAY_HEADERS.userId);
      email = c.req.header(GATEWAY_HEADERS.email);
      displayName = c.req.header(GATEWAY_HEADERS.displayName);
    } else if (config.DEV_USER_ID) {
      userId = config.DEV_USER_ID;
      email = config.DEV_USER_EMAIL ?? `${config.DEV_USER_ID}@dev.local`;
      displayName = config.DEV_USER_DISPLAY_NAME ?? "Dev User";
    }
    if (!userId || !email) {
      throw new UnauthorizedError("Missing gateway identity headers");
    }
    if (config.TRUST_GATEWAY_HEADERS) {
      const scopes = (c.req.header(GATEWAY_HEADERS.scopes) ?? "").split(/\s+/).filter(Boolean);
      if (!scopes.includes("app:warehouse")) {
        throw new UnauthorizedError("Missing app:warehouse scope");
      }
    }
    const user = await users2.upsertFromGateway({
      id: userId,
      email,
      displayName
    });
    c.set("user", user);
    await next();
  });
}

// src/infrastructure/http/error-handler.ts
function handleError(err, c) {
  if (err instanceof NotFoundError) {
    return c.json({ error: err.message }, 404);
  }
  if (err instanceof ValidationError) {
    return c.json({ error: err.message }, 400);
  }
  if (err instanceof UnauthorizedError) {
    return c.json({ error: err.message }, 401);
  }
  if (err instanceof ForbiddenError) {
    return c.json({ error: err.message }, 403);
  }
  console.error(JSON.stringify({ level: "error", message: "Unhandled error", err: String(err) }));
  return c.json({ error: "Internal server error" }, 500);
}

// src/infrastructure/http/app.ts
function createApp(deps2) {
  const app2 = new Hono();
  app2.onError((err, c) => handleError(err, c));
  app2.get("/health", (c) => c.json({ status: "ok" }));
  app2.get(
    "/version",
    (c) => c.json({
      name: deps2.config.PACKAGE_NAME,
      version: deps2.config.PACKAGE_VERSION
    })
  );
  const api = new Hono();
  api.use("*", createGatewayIdentityMiddleware(deps2.config, deps2.users));
  api.get("/folders", async (c) => {
    const folders = await deps2.warehouse.listFolders();
    return c.json(folders);
  });
  api.get("/folders/:folderId/browse", async (c) => {
    const directoryId = c.req.query("directoryId") ?? null;
    const result = await deps2.warehouse.browse({
      rootFolderIdRaw: c.req.param("folderId"),
      directoryIdRaw: directoryId
    });
    return c.json(result);
  });
  api.post("/folders/:folderId/directories", async (c) => {
    const body = await c.req.json();
    if (!body.name?.trim()) {
      return c.json({ error: "name is required" }, 400);
    }
    const created = await deps2.warehouse.createDirectory({
      rootFolderIdRaw: c.req.param("folderId"),
      parentDirectoryIdRaw: body.parentDirectoryId ?? null,
      name: body.name,
      actor: c.get("user")
    });
    return c.json(created, 201);
  });
  api.get("/folders/:folderId/files", async (c) => {
    const directoryId = c.req.query("directoryId") ?? null;
    const result = await deps2.warehouse.browse({
      rootFolderIdRaw: c.req.param("folderId"),
      directoryIdRaw: directoryId
    });
    return c.json(result.files);
  });
  api.post("/folders/:folderId/files", async (c) => {
    const body = await c.req.parseBody();
    const file = body["file"];
    if (!file || typeof file === "string") {
      return c.json({ error: "file is required" }, 400);
    }
    const directoryIdRaw = c.req.query("directoryId") ?? null;
    const buffer = Buffer.from(await file.arrayBuffer());
    const created = await deps2.warehouse.uploadFile({
      rootFolderIdRaw: c.req.param("folderId"),
      directoryIdRaw,
      originalFilename: file.name || "upload",
      mimeType: file.type || "application/octet-stream",
      data: buffer,
      actor: c.get("user")
    });
    return c.json(created, 201);
  });
  api.patch("/directories/:id", async (c) => {
    const body = await c.req.json();
    if (!body.rootFolderId) {
      return c.json({ error: "rootFolderId is required" }, 400);
    }
    const updated = await deps2.warehouse.moveDirectory({
      directoryId: c.req.param("id"),
      targetRootFolderIdRaw: body.rootFolderId,
      targetParentDirectoryIdRaw: body.parentDirectoryId ?? null
    });
    return c.json(updated);
  });
  api.delete("/directories/:id", async (c) => {
    await deps2.warehouse.deleteDirectory(c.req.param("id"));
    return c.body(null, 204);
  });
  api.patch("/files/:id", async (c) => {
    const body = await c.req.json();
    if (!body.folderId) {
      return c.json({ error: "folderId is required" }, 400);
    }
    const updated = await deps2.warehouse.moveFile({
      fileId: c.req.param("id"),
      targetRootFolderIdRaw: body.folderId,
      targetDirectoryIdRaw: body.directoryId ?? null
    });
    return c.json(updated);
  });
  api.delete("/files/:id", async (c) => {
    await deps2.warehouse.deleteFile(c.req.param("id"));
    return c.body(null, 204);
  });
  api.get("/files/:id/content", async (c) => {
    const rangeHeader = c.req.header("range");
    const { file, stream: blob, contentRange } = await deps2.warehouse.openFileContent(
      c.req.param("id"),
      rangeHeader
    );
    const headers = {
      "Content-Type": file.mimeType,
      "Accept-Ranges": "bytes",
      "Content-Disposition": `inline; filename="${encodeURIComponent(file.displayName)}"`
    };
    if (contentRange) {
      const chunkSize = contentRange.end - contentRange.start + 1;
      headers["Content-Range"] = `bytes ${contentRange.start}-${contentRange.end}/${contentRange.total}`;
      headers["Content-Length"] = String(chunkSize);
      return new Response(blob.stream, { status: 206, headers });
    }
    headers["Content-Length"] = String(blob.sizeBytes);
    const body = Readable.toWeb(blob.stream);
    return new Response(body, { status: 200, headers });
  });
  app2.route("/api", api);
  return app2;
}

// src/main.ts
var deps = await createWarehouseDependencies();
var app = createApp(deps);
serve(
  {
    fetch: app.fetch,
    port: deps.config.PORT
  },
  (info) => {
    console.log(`harbour-warehouse listening on http://127.0.0.1:${info.port}`);
  }
);
