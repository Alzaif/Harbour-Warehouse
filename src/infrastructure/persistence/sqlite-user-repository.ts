import { eq } from 'drizzle-orm';
import type { User } from '../../domain/entities/user.js';
import type { ClockPort } from '../../domain/ports/clock.port.js';
import type { UserRepositoryPort } from '../../domain/ports/user-repository.port.js';
import type { WarehouseDatabase } from './create-database.js';
import { users } from './schema.js';

function mapRow(row: typeof users.$inferSelect): User {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class SqliteUserRepository implements UserRepositoryPort {
  constructor(
    private readonly db: WarehouseDatabase,
    private readonly clock: ClockPort,
  ) {}

  async upsertFromGateway(params: {
    id: string;
    email: string;
    displayName?: string | null;
  }): Promise<User> {
    const existing = await this.db
      .select()
      .from(users)
      .where(eq(users.id, params.id))
      .limit(1);

    const now = this.clock.now();
    if (existing[0]) {
      await this.db
        .update(users)
        .set({
          email: params.email,
          displayName: params.displayName ?? null,
          updatedAt: now,
        })
        .where(eq(users.id, params.id));
    } else {
      await this.db.insert(users).values({
        id: params.id,
        email: params.email,
        displayName: params.displayName ?? null,
        createdAt: now,
        updatedAt: now,
      });
    }

    const rows = await this.db.select().from(users).where(eq(users.id, params.id)).limit(1);
    return mapRow(rows[0]!);
  }
}
