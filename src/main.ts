import { serve } from '@hono/node-server';
import { createWarehouseDependencies } from './bootstrap/create-warehouse-dependencies.js';
import { createApp } from './infrastructure/http/app.js';

const deps = await createWarehouseDependencies();
const app = createApp(deps);

serve(
  {
    fetch: app.fetch,
    port: deps.config.PORT,
  },
  (info) => {
    console.log(`harbour-warehouse listening on http://127.0.0.1:${info.port}`);
  },
);
