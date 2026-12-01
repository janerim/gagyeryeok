import type { Category, CategoryType } from '@/types';

/** 초기화 단위. ALL 은 셋을 한 번에 (계좌는 남긴다), FACTORY 는 계좌까지 지워 처음 설치한 상태로 */
export type ResetScope = 'TRANSACTIONS' | 'RECURRINGS' | 'CATEGORIES' | 'ALL' | 'FACTORY';

export type DefaultCategory = { name: string; type: CategoryType; icon: string };

/** 새로 설치했을 때의 기본 카테고리 (마이그레이션 v1 + v3 의 결과와 같다) */
export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  { name: '식비', type: 'EXPENSE', icon: '🍚' },
  { name: '카페·간식', type: 'EXPENSE', icon: '☕' },
  { name: '교통', type: 'EXPENSE', icon: '🚇' },
  { name: '주거·공과금', type: 'EXPENSE', icon: '🏠' },
  { name: '통신', type: 'EXPENSE', icon: '📱' },
  { name: '생활용품', type: 'EXPENSE', icon: '🧺' },
  { name: '의료·건강', type: 'EXPENSE', icon: '💊' },
  { name: '문화·여가', type: 'EXPENSE', icon: '🎬' },
  { name: '쇼핑', type: 'EXPENSE', icon: '🛍️' },
  { name: '클라우드', type: 'EXPENSE', icon: '☁️' },
  { name: '기타 지출', type: 'EXPENSE', icon: '📦' },
  { name: '급여', type: 'INCOME', icon: '💰' },
  { name: '용돈·보너스', type: 'INCOME', icon: '🎁' },
  { name: '기타 수입', type: 'INCOME', icon: '➕' },
];

type Existing = Pick<Category, 'id' | 'name' | 'type' | 'deletedAt'>;

export type CategoryResetPlan = {
  /** 기본 카테고리와 이름이 같아 그대로 쓰는 것. 지워져 있었으면 되살리고 아이콘·순서를 기본값으로 */
  keep: { id: string; icon: string; sortOrder: number }[];
  /** 새로 만들 기본 카테고리 */
  add: (DefaultCategory & { sortOrder: number })[];
  /** 지울 것 (직접 만든 카테고리, 이름이 겹치는 여분) */
  remove: string[];
};

/**
 * 카테고리를 기본값으로 되돌리는 계획.
 * 이름과 구분이 같은 기존 카테고리는 id 를 그대로 둬서, 그 카테고리로 적은 거래가 계속 같은 카테고리로 묶이게 한다.
 * 같은 이름이 여럿이면 지워지지 않은 것을 먼저 쓴다. 순서는 구분(지출·수입)별로 0부터
 */
export function planCategoryReset(existing: Existing[], defaults = DEFAULT_CATEGORIES): CategoryResetPlan {
  const plan: CategoryResetPlan = { keep: [], add: [], remove: [] };
  const used = new Set<string>();
  const order: Record<CategoryType, number> = { EXPENSE: 0, INCOME: 0 };
  for (const d of defaults) {
    const sortOrder = order[d.type]++;
    const matches = existing.filter((c) => c.type === d.type && c.name === d.name && !used.has(c.id));
    const match = matches.find((c) => c.deletedAt === null) ?? matches[0];
    if (match) {
      used.add(match.id);
      plan.keep.push({ id: match.id, icon: d.icon, sortOrder });
    } else {
      plan.add.push({ ...d, sortOrder });
    }
  }
  plan.remove = existing.filter((c) => !used.has(c.id) && c.deletedAt === null).map((c) => c.id);
  return plan;
}
