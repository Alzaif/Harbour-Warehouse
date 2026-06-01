import { describe, expect, it } from 'vitest';
import { sanitizeDirectoryName } from '@/shared/sanitize-directory-name';

describe('sanitizeDirectoryName', () => {
  it('trims unsafe characters', () => {
    expect(sanitizeDirectoryName('  Holiday / 2026  ')).toBe('Holiday _ 2026');
  });

  it('rejects empty names', () => {
    expect(() => sanitizeDirectoryName('   ')).toThrow('Directory name is required');
  });
});
