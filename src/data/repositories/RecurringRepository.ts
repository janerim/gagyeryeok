import type { Recurring, RecurringInput } from '@/types';

export interface RecurringRepository {
  /** 삭제되지 않은 자동이체, 목록 순서(sort_order)대로 */
  list(): Promise<Recurring[]>;
  findById(id: string): Promise<Recurring | null>;
  create(input: RecurringInput): Promise<Recurring>;
  update(id: string, input: RecurringInput): Promise<void>;
  /** entries 순서대로 sort_order 를 0부터 다시 매기고 그룹도 함께 바꾼다 */
  reorder(entries: { id: string; groupId: string | null }[]): Promise<void>;
  /** 이미 만들어진 거래는 그대로 둔다 */
  softDelete(id: string): Promise<void>;
}
