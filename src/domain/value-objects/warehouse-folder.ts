import { ValidationError } from '../../shared/errors.js';

export const WAREHOUSE_FOLDER_IDS = [
  'pictures',
  'videos',
  'documents',
  'music',
] as const;

export type WarehouseFolderId = (typeof WAREHOUSE_FOLDER_IDS)[number];

export interface WarehouseFolderInfo {
  readonly id: WarehouseFolderId;
  readonly name: string;
  readonly description: string;
}

export const WAREHOUSE_FOLDERS: readonly WarehouseFolderInfo[] = [
  { id: 'pictures', name: 'Pictures', description: 'Photos and images' },
  { id: 'videos', name: 'Videos', description: 'Video files' },
  { id: 'documents', name: 'Documents', description: 'PDFs and documents' },
  { id: 'music', name: 'Music', description: 'Audio files' },
];

export function parseWarehouseFolderId(value: string): WarehouseFolderId {
  if ((WAREHOUSE_FOLDER_IDS as readonly string[]).includes(value)) {
    return value as WarehouseFolderId;
  }
  throw new ValidationError(`Unknown folder: ${value}`);
}

const FOLDER_MIME_HINTS: Record<WarehouseFolderId, readonly string[]> = {
  pictures: ['image/'],
  videos: ['video/'],
  documents: ['application/pdf', 'text/', 'application/msword', 'application/vnd.'],
  music: ['audio/'],
};

export function isMimeAllowedForFolder(
  folderId: WarehouseFolderId,
  mimeType: string,
): boolean {
  const hints = FOLDER_MIME_HINTS[folderId];
  const lower = mimeType.toLowerCase();
  return hints.some((hint) => lower.startsWith(hint));
}
