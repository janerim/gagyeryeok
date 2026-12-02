import { create } from 'zustand';
import { repositories } from '@/data/repositories';
import type { RecurringGroup } from '@/types';
import { useRecurringStore } from './recurringStore';

type RecurringGroupStore = {
  groups: RecurringGroup[];
  /** 자동이체 목록에서 접어 둔 그룹 머리글 키. 앱이 켜져 있는 동안만 기억한다 */
  collapsed: Record<string, boolean>;
  toggleCollapsed: (key: string) => void;
  load: () => Promise<void>;
  add: (name: string) => Promise<RecurringGroup>;
  rename: (id: string, name: string) => Promise<void>;
  /** 그룹을 지우면 그 안의 자동이체는 미분류가 된다 */
  remove: (id: string) => Promise<void>;
  reorder: (ids: string[]) => Promise<void>;
};

export const useRecurringGroupStore = create<RecurringGroupStore>((set, get) => ({
  groups: [],
  collapsed: {},
  toggleCollapsed: (key) =>
    set((s) => ({ collapsed: { ...s.collapsed, [key]: !s.collapsed[key] } })),
  load: async () => {
    set({ groups: await repositories.recurringGroup.list() });
  },
  add: async (name) => {
    const created = await repositories.recurringGroup.create(name);
    await get().load();
    return created;
  },
  rename: async (id, name) => {
    await repositories.recurringGroup.rename(id, name);
    await get().load();
  },
  remove: async (id) => {
    await repositories.recurringGroup.remove(id);
    await Promise.all([get().load(), useRecurringStore.getState().load()]);
  },
  reorder: async (ids) => {
    await repositories.recurringGroup.reorder(ids);
    await get().load();
  },
}));
