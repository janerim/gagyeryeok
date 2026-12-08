import { describe, expect, it } from 'vitest';
import {
  dailyTotals,
  expenseByCategory,
  impulseExpense,
  netOf,
  recurringExpense,
  sumTotals,
} from './stats';

const tx = (type: 'INCOME' | 'EXPENSE' | 'TRANSFER', amount: number, date = '2026-11-03') => ({
  type,
  amount,
  date,
});

describe('sumTotals', () => {
  it('수입·지출을 합산하고 이체는 제외', () => {
    expect(
      sumTotals([tx('INCOME', 3_000_000), tx('EXPENSE', 12_000), tx('EXPENSE', 8_000), tx('TRANSFER', 500_000)])
    ).toEqual({ income: 3_000_000, expense: 20_000, excluded: 0 });
  });
  it('빈 목록은 0', () => {
    expect(sumTotals([])).toEqual({ income: 0, expense: 0, excluded: 0 });
  });
});

describe('dailyTotals', () => {
  it('날짜별로 나눠 합산', () => {
    const map = dailyTotals([
      tx('EXPENSE', 5_000, '2026-11-01'),
      tx('EXPENSE', 7_000, '2026-11-01'),
      tx('INCOME', 100_000, '2026-11-02'),
    ]);
    expect(map.get('2026-11-01')).toEqual({ income: 0, expense: 12_000, excluded: 0 });
    expect(map.get('2026-11-02')).toEqual({ income: 100_000, expense: 0, excluded: 0 });
  });
  it('이체만 있는 날은 빠진다', () => {
    const map = dailyTotals([tx('TRANSFER', 500_000, '2026-11-05')]);
    expect(map.has('2026-11-05')).toBe(false);
  });
});

describe('expenseByCategory', () => {
  const c = (type: 'INCOME' | 'EXPENSE' | 'TRANSFER', amount: number, categoryId: string | null) => ({
    type,
    amount,
    categoryId,
  });

  it('지출만 카테고리별로 합산, 큰 순', () => {
    const shares = expenseByCategory([
      c('EXPENSE', 30_000, 'food'),
      c('EXPENSE', 10_000, 'cafe'),
      c('EXPENSE', 60_000, 'food'),
      c('INCOME', 1_000_000, 'salary'),
      c('TRANSFER', 500_000, null),
    ]);
    expect(shares).toEqual([
      { categoryId: 'food', amount: 90_000, ratio: 0.9 },
      { categoryId: 'cafe', amount: 10_000, ratio: 0.1 },
    ]);
  });

  it('지출이 없으면 빈 배열', () => {
    expect(expenseByCategory([c('INCOME', 1000, 'salary')])).toEqual([]);
  });
});

describe('recurringExpense', () => {
  const t = (type: 'INCOME' | 'EXPENSE' | 'TRANSFER', amount: number, recurringId: string | null) => ({
    type,
    amount,
    recurringId,
  });

  it('자동이체로 기록된 지출만 더한다', () => {
    expect(
      recurringExpense([
        t('EXPENSE', 14900, 'r1'),
        t('EXPENSE', 5000, null),
        t('INCOME', 100000, 'r2'),
        t('TRANSFER', 300000, 'r3'),
      ])
    ).toBe(14900);
  });

  it('없으면 0', () => {
    expect(recurringExpense([])).toBe(0);
  });
});

describe('impulseExpense', () => {
  it('충동 구매로 표시한 지출만 합계와 건수를 센다', () => {
    expect(
      impulseExpense([
        { type: 'EXPENSE', amount: 32000, necessity: 'IMPULSE' },
        { type: 'EXPENSE', amount: 8000, necessity: 'IMPULSE' },
        { type: 'EXPENSE', amount: 50000, necessity: 'NEEDED' },
        { type: 'EXPENSE', amount: 4500, necessity: null },
        { type: 'INCOME', amount: 100000, necessity: null },
      ])
    ).toEqual({ amount: 40000, count: 2 });
  });

  it('없으면 0', () => {
    expect(impulseExpense([])).toEqual({ amount: 0, count: 0 });
  });
});

describe('합계에서 제외한 지출', () => {
  const insurance = { ...tx('EXPENSE', 150_000, '2026-11-05'), excludeFromSpending: true, categoryId: 'ins', recurringId: 'r1' };
  const lunch = { ...tx('EXPENSE', 9_000, '2026-11-05'), categoryId: 'food', recurringId: null };
  const pay = { ...tx('INCOME', 3_000_000, '2026-11-05'), categoryId: 'salary', recurringId: null };
  const all = [insurance, lunch, pay];

  it('지출 합계에서 빠지고 따로 모인다', () => {
    expect(sumTotals(all)).toEqual({ income: 3_000_000, expense: 9_000, excluded: 150_000 });
    expect(dailyTotals(all).get('2026-11-05')).toEqual({ income: 3_000_000, expense: 9_000, excluded: 150_000 });
  });

  it('순액은 나간 돈을 전부 뺀다', () => {
    expect(netOf(sumTotals(all))).toBe(2_841_000);
  });

  it('카테고리별 지출과 자동이체 합계에도 들어가지 않는다', () => {
    expect(expenseByCategory(all)).toEqual([{ categoryId: 'food', amount: 9_000, ratio: 1 }]);
    expect(recurringExpense(all)).toBe(0);
  });

  it('제외한 지출만 있는 날도 날짜는 남는다', () => {
    expect(dailyTotals([insurance]).get('2026-11-05')).toEqual({ income: 0, expense: 0, excluded: 150_000 });
  });
});
