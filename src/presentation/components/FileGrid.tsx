import type { WarehouseFile } from '../api/types.js';
import { api } from '../api/client.js';

export interface FileGridProps {
  readonly files: readonly WarehouseFile[];
  readonly selectedId: string | null;
  readonly onSelect: (file: WarehouseFile) => void;
}

function isImage(file: WarehouseFile): boolean {
  return file.mimeType.startsWith('image/');
}

export function FileGrid({ files, selectedId, onSelect }: FileGridProps) {
  if (files.length === 0) {
    return null;
  }

  return (
    <ul className="warehouse-file-grid" aria-label="Files">
      {files.map((file) => (
        <li key={file.id}>
          <button
            type="button"
            className={`warehouse-file-card${
              selectedId === file.id ? ' warehouse-file-card--selected' : ''
            }`}
            onClick={() => onSelect(file)}
          >
            {isImage(file) ? (
              <img
                className="warehouse-file-card__thumb"
                src={api.contentUrl(file.id)}
                alt=""
                loading="lazy"
              />
            ) : (
              <span className="warehouse-file-card__icon" aria-hidden>
                📄
              </span>
            )}
            <span className="warehouse-file-card__name">{file.displayName}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
