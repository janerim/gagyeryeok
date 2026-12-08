import type { Budget } from '@/types';

export interface BudgetRepository {
  list(): Promise<Budget[]>;
  /** 주어진 목록으로 전부 바꾼다. 금액이 0 이하인 줄은 저장하지 않는다 */
  replaceAll(budgets: Budget[]): Promise<void>;
}
