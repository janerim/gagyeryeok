import type { RecurringGroup } from '@/types';

export interface RecurringGroupRepository {
  /** 삭제되지 않은 그룹, 순서대로 */
  list(): Promise<RecurringGroup[]>;
  create(name: string): Promise<RecurringGroup>;
  rename(id: string, name: string): Promise<void>;
  /** 그룹을 지운다. 그 그룹의 자동이체는 미분류가 된다 */
  remove(id: string): Promise<void>;
  /** ids 순서대로 sort_order 를 0부터 다시 매긴다 */
  reorder(ids: string[]): Promise<void>;
}
