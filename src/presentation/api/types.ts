export type WarehouseFolderId = 'pictures' | 'videos' | 'documents' | 'music';

export interface WarehouseFolder {
  readonly id: WarehouseFolderId;
  readonly name: string;
  readonly description: string;
  readonly itemCount: number;
}

export interface WarehouseDirectory {
  readonly id: string;
  readonly rootFolderId: WarehouseFolderId;
  readonly parentId: string | null;
  readonly name: string;
  readonly createdByUserId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface WarehouseBreadcrumb {
  readonly id: string | null;
  readonly name: string;
}

export interface WarehouseBrowseResult {
  readonly rootFolderId: WarehouseFolderId;
  readonly directoryId: string | null;
  readonly breadcrumbs: readonly WarehouseBreadcrumb[];
  readonly directories: readonly WarehouseDirectory[];
  readonly files: readonly WarehouseFile[];
}

export interface WarehouseFile {
  readonly id: string;
  readonly folderId: WarehouseFolderId;
  readonly directoryId: string | null;
  readonly displayName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly uploadedByUserId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type WarehouseSelection =
  | { readonly kind: 'file'; readonly file: WarehouseFile }
  | { readonly kind: 'directory'; readonly directory: WarehouseDirectory };

export interface MoveTarget {
  readonly rootFolderId: WarehouseFolderId;
  readonly rootFolderName: string;
  readonly directoryId: string | null;
  readonly label: string;
}
