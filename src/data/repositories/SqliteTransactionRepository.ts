import { randomUUID } from 'expo-crypto';
import { getDB, nowISO } from '@/data/db/database';
import { EMPTY_SUMS, type AccountSums } from '@/domain/balance';
import type { Necessity, Transaction, TransactionInput, TransactionType } from '@/types';
import type { TransactionRepository } from './TransactionRepository';

type Row = {
  id: string;
  type: TransactionType;
  amount: number;
  date: string;
  account_id: string;
  to_account_id: string | null;
  category_id: string | null;
  memo: string | null;
  recurring_id: string | null;
  necessity: Necessity | null;
  review: string | null;
  exclude_from_spending: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

const toTransaction = (r: Row): Transaction => ({
  id: r.id,
  type: r.type,
  amount: r.amount,
  date: r.date,
  accountId: r.account_id,
  toAccountId: r.to_account_id,
  categoryId: r.category_id,
  memo: r.memo,
  recurringId: r.recurring_id,
  necessity: r.necessity,
  review: r.review,
  excludeFromSpending: r.exclude_from_spending === 1,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  deletedAt: r.deleted_at,
});

/** 저장할 리뷰 값. 리뷰는 지출에만 남긴다 */
const reviewOf = (input: TransactionInput) =>
  input.type === 'EXPENSE'
    ? { necessity: input.necessity ?? null, review: input.review?.trim() || null }
    : { necessity: null, review: null };

export class SqliteTransactionRepository implements TransactionRepository {
  async listByMonth(month: string): Promise<Transaction[]> {
    const db = await getDB();
    const rows = await db.getAllAsync<Row>(
      `SELECT * FROM "transaction"
       WHERE deleted_at IS NULL AND date BETWEEN ? AND ?
       ORDER BY date DESC, created_at DESC`,
      `${month}-01`,
      `${month}-31`
    );
    return rows.map(toTransaction);
  }

  async listBetween(from: string, to: string): Promise<Transaction[]> {
    const db = await getDB();
    const rows = await db.getAllAsync<Row>(
      `SELECT * FROM "transaction"
       WHERE deleted_at IS NULL AND date BETWEEN ? AND ?
       ORDER BY date, created_at`,
      from,
      to
    );
    return rows.map(toTransaction);
  }

  async findById(id: string): Promise<Transaction | null> {
    const db = await getDB();
    const row = await db.getFirstAsync<Row>(
      'SELECT * FROM "transaction" WHERE id = ?',
      id
    );
    return row ? toTransaction(row) : null;
  }

  async create(input: TransactionInput, recurringId?: string): Promise<Transaction> {
    const db = await getDB();
    const now = nowISO();
    const id = randomUUID();
    const { necessity, review } = reviewOf(input);
    const excludeFromSpending = input.type === 'EXPENSE' && input.excludeFromSpending === true;
    await db.runAsync(
      `INSERT INTO "transaction"
         (id, type, amount, date, account_id, to_account_id, category_id, memo, recurring_id,
          necessity, review, exclude_from_spending, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.type,
      input.amount,
      input.date,
      input.accountId,
      input.toAccountId,
      input.categoryId,
      input.memo,
      recurringId ?? null,
      necessity,
      review,
      excludeFromSpending ? 1 : 0,
      now,
      now
    );
    return {
      id,
      ...input,
      recurringId: recurringId ?? null,
      necessity,
      review,
      excludeFromSpending,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
  }

  async update(id: string, input: TransactionInput): Promise<void> {
    const db = await getDB();
    // 리뷰를 넘기지 않은 수정(자동이체가 거래를 맞출 때)은 기존 리뷰를 둔다. 단 지출이 아니게 되면 지운다
    const keep = input.necessity === undefined && input.review === undefined && input.type === 'EXPENSE';
    const { necessity, review } = reviewOf(input);
    await db.runAsync(
      `UPDATE "transaction"
       SET type = ?, amount = ?, date = ?, account_id = ?, to_account_id = ?,
           category_id = ?, memo = ?,
           necessity = CASE WHEN ? THEN necessity ELSE ? END,
           review = CASE WHEN ? THEN review ELSE ? END,
           exclude_from_spending = COALESCE(?, exclude_from_spending),
           updated_at = ?
       WHERE id = ?`,
      input.type,
      input.amount,
      input.date,
      input.accountId,
      input.toAccountId,
      input.categoryId,
      input.memo,
      keep ? 1 : 0,
      necessity,
      keep ? 1 : 0,
      review,
      input.excludeFromSpending === undefined ? null : input.excludeFromSpending ? 1 : 0,
      nowISO(),
      id
    );
  }

  async listUnlinked(): Promise<Transaction[]> {
    const db = await getDB();
    const rows = await db.getAllAsync<Row>(
      `SELECT * FROM "transaction"
       WHERE recurring_id IS NULL AND unlinked_recurring_id IS NULL AND deleted_at IS NULL`
    );
    return rows.map(toTransaction);
  }

  async linkToRecurring(id: string, recurringId: string): Promise<void> {
    const db = await getDB();
    // 다른 자동이체에서 해제한 표시는 남겨 둔다. 지우면 그 자동이체가 이 주기 거래를 다시 만든다
    await db.runAsync(
      `UPDATE "transaction"
       SET recurring_id = ?,
           exclude_from_spending = COALESCE((SELECT exclude_from_spending FROM recurring WHERE id = ?), 0),
           unlinked_recurring_id = CASE WHEN unlinked_recurring_id = ? THEN NULL ELSE unlinked_recurring_id END,
           updated_at = ?
       WHERE id = ?`,
      recurringId,
      recurringId,
      recurringId,
      nowISO(),
      id
    );
  }

  async setExcludedByRecurring(recurringId: string, excluded: boolean): Promise<void> {
    const db = await getDB();
    await db.runAsync(
      `UPDATE "transaction" SET exclude_from_spending = ?, updated_at = ?
       WHERE recurring_id = ? AND exclude_from_spending <> ?`,
      excluded ? 1 : 0,
      nowISO(),
      recurringId,
      excluded ? 1 : 0
    );
  }

  async unlinkFromRecurring(id: string): Promise<void> {
    const db = await getDB();
    await db.runAsync(
      `UPDATE "transaction"
       SET unlinked_recurring_id = recurring_id, recurring_id = NULL, exclude_from_spending = 0, updated_at = ?
       WHERE id = ? AND recurring_id IS NOT NULL`,
      nowISO(),
      id
    );
  }

  async softDelete(id: string): Promise<void> {
    const db = await getDB();
    const now = nowISO();
    await db.runAsync(
      'UPDATE "transaction" SET deleted_at = ?, updated_at = ? WHERE id = ?',
      now,
      now,
      id
    );
  }

  async recentCategoryIds(type: TransactionType, limit: number): Promise<string[]> {
    const db = await getDB();
    const rows = await db.getAllAsync<{ category_id: string }>(
      `SELECT category_id FROM "transaction"
       WHERE deleted_at IS NULL AND type = ? AND category_id IS NOT NULL
       GROUP BY category_id ORDER BY MAX(created_at) DESC LIMIT ?`,
      type,
      limit
    );
    return rows.map((r) => r.category_id);
  }

  async recentAccountIds(type: TransactionType, limit: number): Promise<string[]> {
    const db = await getDB();
    const rows = await db.getAllAsync<{ account_id: string }>(
      `SELECT account_id FROM "transaction"
       WHERE deleted_at IS NULL AND type = ?
       GROUP BY account_id ORDER BY MAX(created_at) DESC LIMIT ?`,
      type,
      limit
    );
    return rows.map((r) => r.account_id);
  }

  async sumsByAccount(): Promise<Map<string, AccountSums>> {
    const db = await getDB();
    // 출금 쪽(account_id)과 이체 입금 쪽(to_account_id)을 따로 집계해 합친다
    const rows = await db.getAllAsync<{
      account_id: string;
      income: number;
      expense: number;
      transfer_in: number;
      transfer_out: number;
    }>(
      `SELECT account_id,
              SUM(CASE WHEN type = 'INCOME' THEN amount ELSE 0 END) AS income,
              SUM(CASE WHEN type = 'EXPENSE' THEN amount ELSE 0 END) AS expense,
              0 AS transfer_in,
              SUM(CASE WHEN type = 'TRANSFER' THEN amount ELSE 0 END) AS transfer_out
       FROM "transaction" WHERE deleted_at IS NULL
       GROUP BY account_id
       UNION ALL
       SELECT to_account_id AS account_id, 0, 0, SUM(amount), 0
       FROM "transaction"
       WHERE deleted_at IS NULL AND type = 'TRANSFER' AND to_account_id IS NOT NULL
       GROUP BY to_account_id`
    );
    const map = new Map<string, AccountSums>();
    for (const r of rows) {
      const prev = map.get(r.account_id) ?? EMPTY_SUMS;
      map.set(r.account_id, {
        income: prev.income + r.income,
        expense: prev.expense + r.expense,
        transferIn: prev.transferIn + r.transfer_in,
        transferOut: prev.transferOut + r.transfer_out,
      });
    }
    return map;
  }

  async recurringDates(recurringId: string): Promise<string[]> {
    const db = await getDB();
    const rows = await db.getAllAsync<{ date: string }>(
      'SELECT date FROM "transaction" WHERE recurring_id = ? OR unlinked_recurring_id = ?',
      recurringId,
      recurringId
    );
    return rows.map((r) => r.date);
  }

  async listByRecurring(recurringId: string): Promise<Transaction[]> {
    const db = await getDB();
    const rows = await db.getAllAsync<Row>(
      `SELECT * FROM "transaction"
       WHERE recurring_id = ? AND deleted_at IS NULL
       ORDER BY date`,
      recurringId
    );
    return rows.map(toTransaction);
  }
}
