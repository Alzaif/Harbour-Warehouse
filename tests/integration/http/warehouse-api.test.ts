import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createWarehouseDependencies } from '@/bootstrap/create-warehouse-dependencies';
import { createApp } from '@/infrastructure/http/app';

describe('warehouse API', () => {
  let dataDir = '';
  let deps: Awaited<ReturnType<typeof createWarehouseDependencies>>;

  afterEach(async () => {
    if (dataDir) {
      await rm(dataDir, { recursive: true, force: true });
    }
  });

  async function setup() {
    dataDir = await mkdtemp(join(tmpdir(), 'warehouse-'));
    deps = await createWarehouseDependencies({
      PORT: '0',
      NODE_ENV: 'test',
      WAREHOUSE_DB_PATH: join(dataDir, 'warehouse.db'),
      WAREHOUSE_DATA_DIR: dataDir,
      TRUST_GATEWAY_HEADERS: 'false',
      DEV_USER_ID: 'test-user',
      DEV_USER_EMAIL: 'test@harbour.local',
    });
    return createApp(deps);
  }

  it('lists folders and uploads a file', async () => {
    const app = await setup();

    const folders = await app.request('/api/folders');
    expect(folders.status).toBe(200);
    const folderList = (await folders.json()) as { id: string }[];
    expect(folderList.some((f) => f.id === 'pictures')).toBe(true);

    const form = new FormData();
    form.append('file', new File([new Uint8Array([1, 2, 3])], 'test.jpg', { type: 'image/jpeg' }));

    const upload = await app.request('/api/folders/pictures/files', {
      method: 'POST',
      body: form,
    });
    expect(upload.status).toBe(201);
    const created = (await upload.json()) as { id: string };
    expect(created.id).toBeTruthy();

    const content = await app.request(`/api/files/${created.id}/content`);
    expect(content.status).toBe(200);
    const contentType = content.headers.get('content-type');
    expect(contentType?.includes('image/jpeg')).toBe(true);
  });

  it('creates, browses, and deletes nested directories', async () => {
    const app = await setup();

    const create = await app.request('/api/folders/pictures/directories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Trips' }),
    });
    expect(create.status).toBe(201);
    const directory = (await create.json()) as { id: string; name: string };
    expect(directory.name).toBe('Trips');

    const browse = await app.request(`/api/folders/pictures/browse?directoryId=${directory.id}`);
    expect(browse.status).toBe(200);
    const contents = (await browse.json()) as {
      directories: unknown[];
      files: unknown[];
      breadcrumbs: { name: string }[];
    };
    expect(contents.directories).toEqual([]);
    expect(contents.files).toEqual([]);
    expect(contents.breadcrumbs.at(-1)?.name).toBe('Trips');

    const remove = await app.request(`/api/directories/${directory.id}`, {
      method: 'DELETE',
    });
    expect(remove.status).toBe(204);
  });
});
