import { Readable } from 'node:stream';
import { Hono } from 'hono';
import type { WarehouseDependencies } from '../../bootstrap/create-warehouse-dependencies.js';
import type { AppVariables } from './gateway-identity.js';
import { createGatewayIdentityMiddleware } from './gateway-identity.js';
import { handleError } from './error-handler.js';

export function createApp(deps: WarehouseDependencies): Hono {
  const app = new Hono();

  app.onError((err, c) => handleError(err, c));

  app.get('/health', (c) => c.json({ status: 'ok' }));
  app.get('/version', (c) =>
    c.json({
      name: deps.config.PACKAGE_NAME,
      version: deps.config.PACKAGE_VERSION,
    }),
  );

  const api = new Hono<{ Variables: AppVariables }>();
  api.use('*', createGatewayIdentityMiddleware(deps.config, deps.users));

  api.get('/folders', async (c) => {
    const folders = await deps.warehouse.listFolders();
    return c.json(folders);
  });

  api.get('/folders/:folderId/browse', async (c) => {
    const directoryId = c.req.query('directoryId') ?? null;
    const result = await deps.warehouse.browse({
      rootFolderIdRaw: c.req.param('folderId'),
      directoryIdRaw: directoryId,
    });
    return c.json(result);
  });

  api.post('/folders/:folderId/directories', async (c) => {
    const body = await c.req.json<{ name?: string; parentDirectoryId?: string | null }>();
    if (!body.name?.trim()) {
      return c.json({ error: 'name is required' }, 400);
    }
    const created = await deps.warehouse.createDirectory({
      rootFolderIdRaw: c.req.param('folderId'),
      parentDirectoryIdRaw: body.parentDirectoryId ?? null,
      name: body.name,
      actor: c.get('user'),
    });
    return c.json(created, 201);
  });

  api.get('/folders/:folderId/files', async (c) => {
    const directoryId = c.req.query('directoryId') ?? null;
    const result = await deps.warehouse.browse({
      rootFolderIdRaw: c.req.param('folderId'),
      directoryIdRaw: directoryId,
    });
    return c.json(result.files);
  });

  api.post('/folders/:folderId/files', async (c) => {
    const body = await c.req.parseBody();
    const file = body['file'];
    if (!file || typeof file === 'string') {
      return c.json({ error: 'file is required' }, 400);
    }
    const directoryIdRaw = c.req.query('directoryId') ?? null;
    const buffer = Buffer.from(await file.arrayBuffer());
    const created = await deps.warehouse.uploadFile({
      rootFolderIdRaw: c.req.param('folderId'),
      directoryIdRaw,
      originalFilename: file.name || 'upload',
      mimeType: file.type || 'application/octet-stream',
      data: buffer,
      actor: c.get('user'),
    });
    return c.json(created, 201);
  });

  api.patch('/directories/:id', async (c) => {
    const body = await c.req.json<{
      rootFolderId?: string;
      parentDirectoryId?: string | null;
    }>();
    if (!body.rootFolderId) {
      return c.json({ error: 'rootFolderId is required' }, 400);
    }
    const updated = await deps.warehouse.moveDirectory({
      directoryId: c.req.param('id'),
      targetRootFolderIdRaw: body.rootFolderId,
      targetParentDirectoryIdRaw: body.parentDirectoryId ?? null,
    });
    return c.json(updated);
  });

  api.delete('/directories/:id', async (c) => {
    await deps.warehouse.deleteDirectory(c.req.param('id'));
    return c.body(null, 204);
  });

  api.patch('/files/:id', async (c) => {
    const body = await c.req.json<{ folderId?: string; directoryId?: string | null }>();
    if (!body.folderId) {
      return c.json({ error: 'folderId is required' }, 400);
    }
    const updated = await deps.warehouse.moveFile({
      fileId: c.req.param('id'),
      targetRootFolderIdRaw: body.folderId,
      targetDirectoryIdRaw: body.directoryId ?? null,
    });
    return c.json(updated);
  });

  api.delete('/files/:id', async (c) => {
    await deps.warehouse.deleteFile(c.req.param('id'));
    return c.body(null, 204);
  });

  api.get('/files/:id/content', async (c) => {
    const rangeHeader = c.req.header('range');
    const { file, stream: blob, contentRange } = await deps.warehouse.openFileContent(
      c.req.param('id'),
      rangeHeader,
    );

    const headers: Record<string, string> = {
      'Content-Type': file.mimeType,
      'Accept-Ranges': 'bytes',
      'Content-Disposition': `inline; filename="${encodeURIComponent(file.displayName)}"`,
    };

    if (contentRange) {
      const chunkSize = contentRange.end - contentRange.start + 1;
      headers['Content-Range'] = `bytes ${contentRange.start}-${contentRange.end}/${contentRange.total}`;
      headers['Content-Length'] = String(chunkSize);
      return new Response(blob.stream as unknown as BodyInit, { status: 206, headers });
    }

    headers['Content-Length'] = String(blob.sizeBytes);
    const body = Readable.toWeb(blob.stream) as ReadableStream<Uint8Array>;
    return new Response(body, { status: 200, headers });
  });

  app.route('/api', api);

  return app;
}
