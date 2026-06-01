const UNSAFE = /[/\\<>:"|?*\x00-\x1f]/g;

export function sanitizeFilename(name: string): string {
  const base = name.replace(UNSAFE, '_').trim() || 'file';
  return base.slice(0, 200);
}
