import type { SQLiteDatabase } from 'expo-sqlite';
import { randomUUID } from 'expo-crypto';

/**
 * 순서대로 적용되는 마이그레이션. 배열 인덱스+1 이 PRAGMA user_version 이 된다.
 * 한 번 배포된 항목은 수정하지 말고 새 항목을 뒤에 추가한다.
 */
export const MIGRATIONS: ((db: SQLiteDatabase) => Promise<void>)[] = [
  // v1: 기획서 6장 스키마 + 기본 카테고리
  async (db) => {
    await db.execAsync(`
      CREATE TABLE account (
        id              TEXT PRIMARY KEY,
        name            TEXT NOT NULL,
        type            TEXT NOT NULL,
        purpose         TEXT,
        initial_balance INTEGER NOT NULL DEFAULT 0,
        sort_order      INTEGER NOT NULL DEFAULT 0,
        is_hidden       INTEGER NOT NULL DEFAULT 0,
        created_at      TEXT NOT NULL,
        updated_at      TEXT NOT NULL,
        deleted_at      TEXT
      );

      CREATE TABLE category (
        id         TEXT PRIMARY KEY,
        name       TEXT NOT NULL,
        type       TEXT NOT NULL,
        icon       TEXT,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE TABLE recurring (
        id            TEXT PRIMARY KEY,
        name          TEXT NOT NULL,
        type          TEXT NOT NULL,
        amount        INTEGER NOT NULL,
        account_id    TEXT NOT NULL,
        to_account_id TEXT,
        category_id   TEXT,
        cycle         TEXT NOT NULL,
        billing_day   INTEGER NOT NULL,
        start_date    TEXT NOT NULL,
        end_date      TEXT,
        created_at    TEXT NOT NULL,
        updated_at    TEXT NOT NULL,
        deleted_at    TEXT
      );

      CREATE TABLE "transaction" (
        id            TEXT PRIMARY KEY,
        type          TEXT NOT NULL,
        amount        INTEGER NOT NULL,
        date          TEXT NOT NULL,
        account_id    TEXT NOT NULL,
        to_account_id TEXT,
        category_id   TEXT,
        memo          TEXT,
        recurring_id  TEXT,
        created_at    TEXT NOT NULL,
        updated_at    TEXT NOT NULL,
        deleted_at    TEXT
      );

      CREATE INDEX idx_tx_date ON "transaction"(date);
      CREATE INDEX idx_tx_account ON "transaction"(account_id);
      CREATE INDEX idx_tx_recurring ON "transaction"(recurring_id);
    `);

    const now = new Date().toISOString();
    const seed: [string, 'EXPENSE' | 'INCOME', string][] = [
      ['식비', 'EXPENSE', '🍚'],
      ['카페·간식', 'EXPENSE', '☕'],
      ['교통', 'EXPENSE', '🚇'],
      ['주거·공과금', 'EXPENSE', '🏠'],
      ['통신', 'EXPENSE', '📱'],
      ['생활용품', 'EXPENSE', '🧺'],
      ['의료·건강', 'EXPENSE', '💊'],
      ['문화·여가', 'EXPENSE', '🎬'],
      ['쇼핑', 'EXPENSE', '🛍️'],
      ['구독', 'EXPENSE', '🔁'],
      ['기타 지출', 'EXPENSE', '📦'],
      ['급여', 'INCOME', '💰'],
      ['용돈·보너스', 'INCOME', '🎁'],
      ['기타 수입', 'INCOME', '➕'],
    ];
    const stmt = await db.prepareAsync(
      `INSERT INTO category (id, name, type, icon, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    try {
      for (let i = 0; i < seed.length; i++) {
        const [name, type, icon] = seed[i];
        await stmt.executeAsync(randomUUID(), name, type, icon, i, now, now);
      }
    } finally {
      await stmt.finalizeAsync();
    }
  },
  // v2: 홈(캘린더)에 잔액을 보여줄 계좌 표시. 한 계좌만 1
  async (db) => {
    await db.execAsync(
      'ALTER TABLE account ADD COLUMN show_on_home INTEGER NOT NULL DEFAULT 0'
    );
  },
  // v3: 새 설치의 기본 카테고리 '구독'을 '클라우드'로. 구독 여부는 자동이체로 구분한다.
  // 계좌가 있으면 이미 쓰는 사용자이므로 기존 카테고리를 건드리지 않는다
  async (db) => {
    const inUse = await db.getFirstAsync('SELECT 1 FROM account LIMIT 1');
    if (inUse) return;
    await db.runAsync(
      `UPDATE category SET name = '클라우드', icon = '☁️', updated_at = ?
       WHERE name = '구독' AND type = 'EXPENSE'`,
      new Date().toISOString()
    );
  },
  // v4: 사용자가 자동이체 연결을 해제한 거래. 다시 자동 연결하거나 그 주기 거래를 또 만들지 않기 위해 남긴다
  async (db) => {
    await db.execAsync('ALTER TABLE "transaction" ADD COLUMN unlinked_recurring_id TEXT');
  },
  // v5: 지출 리뷰. necessity 는 'NEEDED'(필수) / 'IMPULSE'(충동) / NULL(표시 안 함), review 는 한 줄 메모
  async (db) => {
    await db.execAsync(`
      ALTER TABLE "transaction" ADD COLUMN necessity TEXT;
      ALTER TABLE "transaction" ADD COLUMN review TEXT;
    `);
  },
  // v6: 주간·월간 회고 메모. period_key 는 주간이면 그 주 월요일(YYYY-MM-DD), 월간이면 YYYY-MM
  async (db) => {
    await db.execAsync(`
      CREATE TABLE retrospective (
        period_type TEXT NOT NULL,
        period_key  TEXT NOT NULL,
        note        TEXT NOT NULL,
        created_at  TEXT NOT NULL,
        updated_at  TEXT NOT NULL,
        PRIMARY KEY (period_type, period_key)
      );
    `);
  },
  // v7: 자동이체 그룹과 목록 순서. 기존 자동이체는 만든 순서대로 번호를 매긴다
  async (db) => {
    await db.execAsync(`
      CREATE TABLE recurring_group (
        id         TEXT PRIMARY KEY,
        name       TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );
      ALTER TABLE recurring ADD COLUMN group_id TEXT;
      ALTER TABLE recurring ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;
      UPDATE recurring SET sort_order = (
        SELECT COUNT(*) FROM recurring AS r
        WHERE r.created_at < recurring.created_at
           OR (r.created_at = recurring.created_at AND r.id < recurring.id)
      );
    `);
  },
  // v8: 예산. 달마다 따로 두지 않고 매달 같은 금액. category_id 가 NULL 인 줄이 한 달 전체 예산
  async (db) => {
    await db.execAsync(`
      CREATE TABLE budget (
        id          TEXT PRIMARY KEY,
        category_id TEXT,
        amount      INTEGER NOT NULL,
        created_at  TEXT NOT NULL,
        updated_at  TEXT NOT NULL
      );
      CREATE UNIQUE INDEX idx_budget_category ON budget(COALESCE(category_id, ''));
    `);
  },
  // v9: 지출 합계에서 빼는 자동이체. 거래에도 같은 값을 적어 둔다 (자동이체가 지워져도 그 거래는 계속 빠지게)
  async (db) => {
    await db.execAsync(`
      ALTER TABLE recurring ADD COLUMN exclude_from_spending INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE "transaction" ADD COLUMN exclude_from_spending INTEGER NOT NULL DEFAULT 0;
    `);
  },
];
