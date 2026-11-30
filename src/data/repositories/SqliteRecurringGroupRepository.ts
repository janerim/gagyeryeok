import { randomUUID } from 'expo-crypto';
import { getDB, nowISO } from '@/data/db/database';
import type { RecurringGroup } from '@/types';
import type { RecurringGroupRepository } from './RecurringGroupRepository';

type Row = {
  id: string;
  name: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

const toGroup = (r: Row): RecurringGroup => ({
  id: r.id,
  name: r.name,
  sortOrder: r.sort_order,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  deletedAt: r.deleted_at,
});

export class SqliteRecurringGroupRepository implements RecurringGroupRepository {
  async list(): Promise<RecurringGroup[]> {
    const db = await getDB();
    const rows = await db.getAllAsync<Row>(
      'SELECT * FROM recurring_group WHERE deleted_at IS NULL ORDER BY sort_order, created_at'
    );
    return rows.map(toGroup);
  }

  async create(name: string): Promise<RecurringGroup> {
    const db = await getDB();
    const now = nowISO();
    const id = randomUUID();
    const max = await db.getFirstAsync<{ m: number | null }>(
      'SELECT MAX(sort_order) AS m FROM recurring_group WHERE deleted_at IS NULL'
    );
    const sortOrder = (max?.m ?? -1) + 1;
    await db.runAsync(
      `INSERT INTO recurring_group (id, name, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
      id,
      name,
      sortOrder,
      now,
      now
    );
    return { id, name, sortOrder, createdAt: now, updatedAt: now, deletedAt: null };
  }

  async rename(id: string, name: string): Promise<void> {
    const db = await getDB();
    await db.runAsync(
      'UPDATE recurring_group SET name = ?, updated_at = ? WHERE id = ?',
      name,
      nowISO(),
      id
    );
  }

  async remove(id: string): Promise<void> {
    const db = await getDB();
    const now = nowISO();
    await db.withTransactionAsync(async () => {
      await db.runAsync(
        'UPDATE recurring SET group_id = NULL, updated_at = ? WHERE group_id = ?',
        now,
        id
      );
      await db.runAsync(
        'UPDATE recurring_group SET deleted_at = ?, updated_at = ? WHERE id = ?',
        now,
        now,
        id
      );
    });
  }

  async reorder(ids: string[]): Promise<void> {
    const db = await getDB();
    const now = nowISO();
    await db.withTransactionAsync(async () => {
      for (let i = 0; i < ids.length; i++) {
        await db.runAsync(
          'UPDATE recurring_group SET sort_order = ?, updated_at = ? WHERE id = ?',
          i,
          now,
          ids[i]
        );
      }
    });
  }
}
