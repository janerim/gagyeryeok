import { randomUUID } from 'expo-crypto';
import { getDB, nowISO } from '@/data/db/database';
import type { Budget } from '@/types';
import type { BudgetRepository } from './BudgetRepository';

export class SqliteBudgetRepository implements BudgetRepository {
  async list(): Promise<Budget[]> {
    const db = await getDB();
    const rows = await db.getAllAsync<{ category_id: string | null; amount: number }>(
      'SELECT category_id, amount FROM budget'
    );
    return rows.map((r) => ({ categoryId: r.category_id, amount: r.amount }));
  }

  async replaceAll(budgets: Budget[]): Promise<void> {
    const db = await getDB();
    const now = nowISO();
    // 같은 카테고리가 두 번 오면 뒤의 것만 남긴다 (카테고리당 한 줄)
    const byCategory = new Map(budgets.filter((b) => b.amount > 0).map((b) => [b.categoryId, b.amount]));
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM budget');
      for (const [categoryId, amount] of byCategory) {
        await db.runAsync(
          'INSERT INTO budget (id, category_id, amount, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
          randomUUID(),
          categoryId,
          amount,
          now,
          now
        );
      }
    });
  }
}
