import { create } from 'zustand';
import { repositories } from '@/data/repositories';
import type { Budget } from '@/types';

type BudgetStore = {
  budgets: Budget[];
  load: () => Promise<void>;
  save: (budgets: Budget[]) => Promise<void>;
};

export const useBudgetStore = create<BudgetStore>((set, get) => ({
  budgets: [],
  load: async () => {
    set({ budgets: await repositories.budget.list() });
  },
  save: async (budgets) => {
    await repositories.budget.replaceAll(budgets);
    await get().load();
  },
}));
