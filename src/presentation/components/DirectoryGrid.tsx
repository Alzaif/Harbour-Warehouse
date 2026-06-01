import type { WarehouseDirectory } from '../api/types.js';

export interface DirectoryGridProps {
  readonly directories: readonly WarehouseDirectory[];
  readonly selectedId: string | null;
  readonly onSelect: (directory: WarehouseDirectory) => void;
  readonly onOpen: (directory: WarehouseDirectory) => void;
}

export function DirectoryGrid({
  directories,
  selectedId,
  onSelect,
  onOpen,
}: DirectoryGridProps) {
  if (directories.length === 0) {
    return null;
  }

  return (
    <ul className="warehouse-directory-grid" aria-label="Folders">
      {directories.map((directory) => (
        <li key={directory.id}>
          <button
            type="button"
            className={`warehouse-directory-card${
              selectedId === directory.id ? ' warehouse-directory-card--selected' : ''
            }`}
            onClick={() => onSelect(directory)}
            onDoubleClick={() => onOpen(directory)}
          >
            <span className="warehouse-directory-card__icon" aria-hidden>
              📁
            </span>
            <span className="warehouse-directory-card__name">{directory.name}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
