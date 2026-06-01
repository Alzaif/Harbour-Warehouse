import type { WarehouseBreadcrumb } from '../api/types.js';

export interface BreadcrumbNavProps {
  readonly breadcrumbs: readonly WarehouseBreadcrumb[];
  readonly onNavigate: (directoryId: string | null) => void;
}

export function BreadcrumbNav({ breadcrumbs, onNavigate }: BreadcrumbNavProps) {
  return (
    <nav className="warehouse-breadcrumbs" aria-label="Folder path">
      <ol className="warehouse-breadcrumbs__list">
        {breadcrumbs.map((crumb, index) => {
          const isLast = index === breadcrumbs.length - 1;
          return (
            <li key={crumb.id ?? 'root'} className="warehouse-breadcrumbs__item">
              {isLast ? (
                <span className="warehouse-breadcrumbs__current" aria-current="page">
                  {crumb.name}
                </span>
              ) : (
                <button
                  type="button"
                  className="warehouse-breadcrumbs__link"
                  onClick={() => onNavigate(crumb.id)}
                >
                  {crumb.name}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
