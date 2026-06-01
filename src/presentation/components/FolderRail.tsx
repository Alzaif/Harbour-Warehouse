import type { WarehouseFolder, WarehouseFolderId } from '../api/types.js';

export interface FolderRailProps {
  readonly folders: readonly WarehouseFolder[];
  readonly activeId: WarehouseFolderId;
  readonly onSelect: (id: WarehouseFolderId) => void;
}

export function FolderRail({ folders, activeId, onSelect }: FolderRailProps) {
  return (
    <nav className="warehouse-sidebar" aria-label="Library folders">
      <p className="warehouse-sidebar__title">Library</p>
      <ul className="warehouse-folder-list">
        {folders.map((folder) => (
          <li key={folder.id}>
            <button
              type="button"
              className={`warehouse-folder-btn${folder.id === activeId ? ' warehouse-folder-btn--active' : ''}`}
              onClick={() => onSelect(folder.id)}
            >
              <span>{folder.name}</span>
              <span className="warehouse-folder-btn__count">{folder.itemCount} items</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
