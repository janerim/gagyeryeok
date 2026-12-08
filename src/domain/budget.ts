import { differenceInCalendarDays, endOfMonth, parseISO } from 'date-fns';
import type { Budget, Transaction } from '@/types';
import { countsAsSpending } from './stats';

export type BudgetLine = {
  /** null 이면 한 달 전체 */
  categoryId: string | null;
  budget: number;
  spent: number;
  /** 남은 돈. 넘겼으면 음수 */
  remaining: number;
  /** 쓴 비율 0~. 1을 넘으면 초과 */
  ratio: number;
  over: boolean;
};

export type BudgetStatus = {
  /** 한 달 전체 예산. 정하지 않았으면 null */
  total: BudgetLine | null;
  /** 카테고리별 예산. 많이 쓴 비율 순 */
  categories: BudgetLine[];
};

const line = (categoryId: string | null, budget: number, spent: number): BudgetLine => ({
  categoryId,
  budget,
  spent,
  remaining: budget - spent,
  ratio: spent / budget,
  over: spent > budget,
});

/**
 * 한 달 거래(txs)로 예산 대비 지출을 계산한다. 지출만 세고, 이체와 '합계에서 제외'한 자동이체 지출은 세지 않는다.
 * 지워진 카테고리의 예산은 뺀다 (liveCategoryIds 에 없는 것)
 */
export function budgetStatus(
  budgets: Budget[],
  txs: (Pick<Transaction, 'type' | 'amount' | 'categoryId'> & { excludeFromSpending?: boolean })[],
  liveCategoryIds: ReadonlySet<string>
): BudgetStatus {
  let totalSpent = 0;
  const spentBy = new Map<string, number>();
  for (const t of txs) {
    if (!countsAsSpending(t)) continue;
    totalSpent += t.amount;
    if (t.categoryId) spentBy.set(t.categoryId, (spentBy.get(t.categoryId) ?? 0) + t.amount);
  }

  let total: BudgetLine | null = null;
  const categories: BudgetLine[] = [];
  for (const b of budgets) {
    if (b.amount <= 0) continue;
    if (b.categoryId === null) total = line(null, b.amount, totalSpent);
    else if (liveCategoryIds.has(b.categoryId)) {
      categories.push(line(b.categoryId, b.amount, spentBy.get(b.categoryId) ?? 0));
    }
  }
  categories.sort((a, b) => b.ratio - a.ratio || b.budget - a.budget);
  return { total, categories };
}

/**
 * 남은 예산을 이 달 남은 날(오늘 포함)로 나눈 하루치.
 * month(YYYY-MM)가 오늘이 속한 달이 아니거나 남은 돈이 없으면 null
 */
export function dailyAllowance(
  remaining: number,
  month: string,
  today: string
): { daysLeft: number; perDay: number } | null {
  if (today.slice(0, 7) !== month || remaining <= 0) return null;
  const date = parseISO(today);
  const daysLeft = differenceInCalendarDays(endOfMonth(date), date) + 1;
  return { daysLeft, perDay: Math.floor(remaining / daysLeft) };
}

/** 카테고리별 예산의 합이 전체 예산을 넘는 금액. 넘지 않거나 전체 예산이 없으면 0 */
export function categoryBudgetExcess(budgets: Budget[]): number {
  const total = budgets.find((b) => b.categoryId === null && b.amount > 0);
  if (!total) return 0;
  const sum = budgets.reduce((s, b) => (b.categoryId !== null && b.amount > 0 ? s + b.amount : s), 0);
  return Math.max(0, sum - total.amount);
}
