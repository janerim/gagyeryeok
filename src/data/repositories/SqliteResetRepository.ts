import type { SQLiteDatabase } from 'expo-sqlite';
import { randomUUID } from 'expo-crypto';
import { getDB, nowISO } from '@/data/db/database';
import { planCategoryReset } from '@/domain/reset';
import type { CategoryType } from '@/types';
import type { ResetCounts, ResetRepository } from './ResetRepository';

type CategoryRow = { id: string; name: string; type: CategoryType; deleted_at: string | null };

const listCategories = (db: SQLiteDatabase) =>
  db.getAllAsync<CategoryRow>('SELECT id, name, type, deleted_at FROM category');

const planFor = (rows: CategoryRow[]) =>
  planCategoryReset(rows.map((r) => ({ id: r.id, name: r.name, type: r.type, deletedAt: r.deleted_at })));

async function transactions(db: SQLiteDatabase): Promise<void> {
  const now = nowISO();
  // 살아 있는 자동이체와 이어진 거래(해제 표시 포함)는 흔적을 남겨야 그 주기 거래가 다시 생기지 않는다
  const tied = `(recurring_id IN (SELECT id FROM recurring WHERE deleted_at IS NULL)
              OR unlinked_recurring_id IN (SELECT id FROM recurring WHERE deleted_at IS NULL))`;
  await db.runAsync(`DELETE FROM "transaction" WHERE NOT COALESCE(${tied}, 0)`);
  // 남기는 것은 날짜와 자동이체 연결뿐이다
  await db.runAsync(
    `UPDATE "transaction"
     SET deleted_at = COALESCE(deleted_at, ?), updated_at = ?, memo = NULL, review = NULL, necessity = NULL`,
    now,
    now
  );
  await db.runAsync('DELETE FROM retrospective');
}

async function recurrings(db: SQLiteDatabase): Promise<void> {
  await db.runAsync(
    `UPDATE "transaction" SET recurring_id = NULL, unlinked_recurring_id = NULL, updated_at = ?
     WHERE recurring_id IS NOT NULL OR unlinked_recurring_id IS NOT NULL`,
    nowISO()
  );
  // 자동이체가 없어졌으니 흔적으로만 남겨 둔 삭제된 거래도 필요 없다
  await db.runAsync('DELETE FROM "transaction" WHERE deleted_at IS NOT NULL');
  await db.runAsync('DELETE FROM recurring');
  await db.runAsync('DELETE FROM recurring_group');
}

async function categories(db: SQLiteDatabase): Promise<void> {
  const now = nowISO();
  const plan = planFor(await listCategories(db));
  for (const k of plan.keep) {
    await db.runAsync(
      'UPDATE category SET icon = ?, sort_order = ?, deleted_at = NULL, updated_at = ? WHERE id = ?',
      k.icon,
      k.sortOrder,
      now,
      k.id
    );
  }
  for (const id of plan.remove) {
    await db.runAsync('UPDATE category SET deleted_at = ?, updated_at = ? WHERE id = ?', now, now, id);
  }
  for (const a of plan.add) {
    await db.runAsync(
      `INSERT INTO category (id, name, type, icon, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      randomUUID(),
      a.name,
      a.type,
      a.icon,
      a.sortOrder,
      now,
      now
    );
  }
  // 없어진 카테고리의 예산은 보여줄 곳이 없다. 전체 예산과 남은 카테고리의 예산은 둔다
  await db.runAsync(
    `DELETE FROM budget
     WHERE category_id IS NOT NULL
       AND category_id NOT IN (SELECT id FROM category WHERE deleted_at IS NULL)`
  );
  // 지워진 카테고리 중 어느 거래·자동이체도 쓰지 않는 것은 이름을 보여줄 일이 없으니 완전히 지운다
  await db.runAsync(
    `DELETE FROM category
     WHERE deleted_at IS NOT NULL
       AND id NOT IN (SELECT category_id FROM "transaction" WHERE category_id IS NOT NULL)
       AND id NOT IN (SELECT category_id FROM recurring WHERE category_id IS NOT NULL)`
  );
}

export class SqliteResetRepository implements ResetRepository {
  async counts(): Promise<ResetCounts> {
    const db = await getDB();
    const count = async (sql: string) => (await db.getFirstAsync<{ n: number }>(sql))?.n ?? 0;
    return {
      transactions: await count('SELECT COUNT(*) AS n FROM "transaction" WHERE deleted_at IS NULL'),
      retrospectives: await count('SELECT COUNT(*) AS n FROM retrospective'),
      recurrings: await count('SELECT COUNT(*) AS n FROM recurring WHERE deleted_at IS NULL'),
      recurringGroups: await count('SELECT COUNT(*) AS n FROM recurring_group WHERE deleted_at IS NULL'),
      customCategories: planFor(await listCategories(db)).remove.length,
      accounts: await count('SELECT COUNT(*) AS n FROM account WHERE deleted_at IS NULL'),
    };
  }

  private async run(...steps: ((db: SQLiteDatabase) => Promise<void>)[]): Promise<void> {
    const db = await getDB();
    // 중간에 실패하면 아무것도 지워지지 않게 한 트랜잭션으로 묶는다
    await db.withTransactionAsync(async () => {
      for (const step of steps) await step(db);
    });
  }

  resetTransactions(): Promise<void> {
    return this.run(transactions);
  }

  resetRecurrings(): Promise<void> {
    return this.run(recurrings);
  }

  resetCategories(): Promise<void> {
    return this.run(categories);
  }

  resetAll(): Promise<void> {
    // 자동이체를 먼저 지워야 거래를 흔적 없이 지울 수 있다
    return this.run(recurrings, transactions, categories);
  }

  resetFactory(): Promise<void> {
    // 거래와 자동이체가 모두 없어진 뒤라 계좌를 참조하는 것이 남지 않는다
    return this.run(recurrings, transactions, categories, async (db) => {
      await db.runAsync('DELETE FROM account');
      await db.runAsync('DELETE FROM budget');
    });
  }
}
