import React from 'react';
import type { WarehouseFile } from '../api/types.js';
import { api } from '../api/client.js';

export interface FilePreviewProps {
  readonly file: WarehouseFile;
}

export function FilePreview({ file }: FilePreviewProps) {
  const url = api.contentUrl(file.id);
  const mime = file.mimeType.toLowerCase();

  return (
    <aside className="warehouse-preview" aria-label="File preview">
      <div className="warehouse-preview__header">{file.displayName}</div>
      <div className="warehouse-preview__body">
        {mime.startsWith('image/') ? (
          <img className="warehouse-preview__media" src={url} alt={file.displayName} />
        ) : null}
        {mime.startsWith('video/') ? (
          <video className="warehouse-preview__video" src={url} controls />
        ) : null}
        {mime.startsWith('audio/') ? (
          <audio className="warehouse-preview__audio" src={url} controls />
        ) : null}
        {mime === 'application/pdf' ? (
          <iframe className="warehouse-preview__pdf" src={url} title={file.displayName} />
        ) : null}
        {!mime.startsWith('image/') &&
        !mime.startsWith('video/') &&
        !mime.startsWith('audio/') &&
        mime !== 'application/pdf' ? (
          <div>
            <p>Preview not available for this file type.</p>
            <a href={url} download={file.displayName}>
              Download
            </a>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
