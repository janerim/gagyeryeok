import { describe, expect, it } from 'vitest';
import { budgetStatus, categoryBudgetExcess, dailyAllowance } from './budget';

const tx = (type: 'INCOME' | 'EXPENSE' | 'TRANSFER', amount: number, categoryId: string | null) => ({
  type,
  amount,
  categoryId,
});

describe('budgetStatus', () => {
  const live = new Set(['food', 'cafe', 'shopping']);
  const txs = [
    tx('EXPENSE', 300000, 'food'),
    tx('EXPENSE', 60000, 'cafe'),
    tx('EXPENSE', 40000, 'cafe'),
    tx('EXPENSE', 50000, null),
    tx('INCOME', 3000000, 'salary'),
    tx('TRANSFER', 500000, null),
  ];

  it('전체 예산은 지출만 센다 (수입·이체 제외, 카테고리 없는 지출 포함)', () => {
    const s = budgetStatus([{ categoryId: null, amount: 1000000 }], txs, live);
    expect(s.total).toEqual({
      categoryId: null,
      budget: 1000000,
      spent: 450000,
      remaining: 550000,
      ratio: 0.45,
      over: false,
    });
    expect(s.categories).toEqual([]);
  });

  it('카테고리별 예산은 많이 쓴 비율 순, 넘기면 over', () => {
    const s = budgetStatus(
      [
        { categoryId: 'food', amount: 400000 },
        { categoryId: 'cafe', amount: 80000 },
        { categoryId: 'shopping', amount: 100000 },
      ],
      txs,
      live
    );
    expect(s.total).toBeNull();
    expect(s.categories.map((c) => [c.categoryId, c.spent, c.remaining, c.over])).toEqual([
      ['cafe', 100000, -20000, true],
      ['food', 300000, 100000, false],
      ['shopping', 0, 100000, false],
    ]);
  });

  it('딱 맞게 쓴 것은 초과가 아니다', () => {
    const s = budgetStatus([{ categoryId: 'food', amount: 300000 }], txs, live);
    expect(s.categories[0]).toMatchObject({ remaining: 0, ratio: 1, over: false });
  });

  it('합계에서 제외한 자동이체 지출은 세지 않는다', () => {
    const s = budgetStatus(
      [
        { categoryId: null, amount: 1000000 },
        { categoryId: 'food', amount: 400000 },
      ],
      [...txs, { ...tx('EXPENSE', 150000, 'food'), excludeFromSpending: true }],
      live
    );
    expect(s.total?.spent).toBe(450000);
    expect(s.categories[0].spent).toBe(300000);
  });

  it('지워진 카테고리와 0원 예산은 뺀다', () => {
    const s = budgetStatus(
      [
        { categoryId: 'gone', amount: 50000 },
        { categoryId: 'food', amount: 0 },
        { categoryId: null, amount: 0 },
      ],
      txs,
      live
    );
    expect(s).toEqual({ total: null, categories: [] });
  });
});

describe('dailyAllowance', () => {
  it('오늘을 포함한 남은 날로 나눈다', () => {
    expect(dailyAllowance(550000, '2026-12', '2026-12-04')).toEqual({ daysLeft: 28, perDay: 19642 });
    expect(dailyAllowance(30000, '2026-12', '2026-12-31')).toEqual({ daysLeft: 1, perDay: 30000 });
  });

  it('다른 달을 보고 있거나 남은 돈이 없으면 null', () => {
    expect(dailyAllowance(550000, '2026-11', '2026-12-04')).toBeNull();
    expect(dailyAllowance(0, '2026-12', '2026-12-04')).toBeNull();
    expect(dailyAllowance(-1000, '2026-12', '2026-12-04')).toBeNull();
  });
});

describe('categoryBudgetExcess', () => {
  it('카테고리 예산 합이 전체를 넘는 만큼', () => {
    const budgets = [
      { categoryId: null, amount: 500000 },
      { categoryId: 'food', amount: 400000 },
      { categoryId: 'cafe', amount: 150000 },
    ];
    expect(categoryBudgetExcess(budgets)).toBe(50000);
    expect(categoryBudgetExcess(budgets.slice(0, 2))).toBe(0);
  });

  it('전체 예산이 없으면 0', () => {
    expect(categoryBudgetExcess([{ categoryId: 'food', amount: 400000 }])).toBe(0);
  });
});
