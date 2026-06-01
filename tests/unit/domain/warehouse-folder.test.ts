import { describe, expect, it } from 'vitest';
import {
  isMimeAllowedForFolder,
  parseWarehouseFolderId,
} from '@/domain/value-objects/warehouse-folder';

describe('warehouse-folder', () => {
  it('parses known folder ids', () => {
    expect(parseWarehouseFolderId('pictures')).toBe('pictures');
  });

  it('rejects unknown folder ids', () => {
    expect(() => parseWarehouseFolderId('other')).toThrow(/unknown folder/i);
  });

  it('allows image mime in pictures', () => {
    expect(isMimeAllowedForFolder('pictures', 'image/jpeg')).toBe(true);
  });
});
