import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FilePreview } from '@/presentation/components/FilePreview';

describe('FilePreview', () => {
  it('renders image preview for images', () => {
    render(
      <FilePreview
        file={{
          id: '1',
          folderId: 'pictures',
          displayName: 'photo.jpg',
          mimeType: 'image/jpeg',
          sizeBytes: 100,
          uploadedByUserId: 'u1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        }}
      />,
    );

    expect(screen.getByRole('img', { name: 'photo.jpg' })).toBeInTheDocument();
  });
});
