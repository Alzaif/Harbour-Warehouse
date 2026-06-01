const UNSAFE = /[/\\<>:"|?*\x00-\x1f]/g;

export function sanitizeDirectoryName(name: string): string {
  const base = name.replace(UNSAFE, '_').trim();
  if (!base) {
    throw new Error('Directory name is required');
  }
  return base.slice(0, 200);
}
