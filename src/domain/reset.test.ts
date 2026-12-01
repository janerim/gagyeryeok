import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES, planCategoryReset } from './reset';
import type { CategoryType } from '@/types';

const cat = (id: string, name: string, type: CategoryType = 'EXPENSE', deletedAt: string | null = null) => ({
  id,
  name,
  type,
  deletedAt,
});

const defaults = [
  { name: '식비', type: 'EXPENSE' as const, icon: '🍚' },
  { name: '교통', type: 'EXPENSE' as const, icon: '🚇' },
  { name: '급여', type: 'INCOME' as const, icon: '💰' },
];

describe('planCategoryReset', () => {
  it('이름이 같은 카테고리는 id 를 그대로 두고 아이콘·순서만 기본값으로', () => {
    const plan = planCategoryReset([cat('a', '교통'), cat('b', '식비'), cat('c', '급여', 'INCOME')], defaults);
    expect(plan.keep).toEqual([
      { id: 'b', icon: '🍚', sortOrder: 0 },
      { id: 'a', icon: '🚇', sortOrder: 1 },
      { id: 'c', icon: '💰', sortOrder: 0 },
    ]);
    expect(plan.add).toEqual([]);
    expect(plan.remove).toEqual([]);
  });

  it('직접 만든 카테고리는 지우고 없는 기본 카테고리는 만든다', () => {
    const plan = planCategoryReset([cat('a', '식비'), cat('x', '반려동물')], defaults);
    expect(plan.keep.map((k) => k.id)).toEqual(['a']);
    expect(plan.add).toEqual([
      { name: '교통', type: 'EXPENSE', icon: '🚇', sortOrder: 1 },
      { name: '급여', type: 'INCOME', icon: '💰', sortOrder: 0 },
    ]);
    expect(plan.remove).toEqual(['x']);
  });

  it('지웠던 기본 카테고리는 되살린다. 살아 있는 같은 이름이 있으면 그쪽을 쓴다', () => {
    const revived = planCategoryReset([cat('old', '식비', 'EXPENSE', '2026-01-01')], defaults);
    expect(revived.keep[0]).toEqual({ id: 'old', icon: '🍚', sortOrder: 0 });
    expect(revived.remove).toEqual([]);

    const both = planCategoryReset(
      [cat('old', '식비', 'EXPENSE', '2026-01-01'), cat('live', '식비'), cat('dup', '식비')],
      defaults
    );
    expect(both.keep[0].id).toBe('live');
    expect(both.remove).toEqual(['dup']); // 이미 지워진 old 는 건드리지 않는다
  });

  it('이름이 같아도 구분이 다르면 다른 카테고리', () => {
    const plan = planCategoryReset([cat('i', '식비', 'INCOME')], defaults);
    expect(plan.keep).toEqual([]);
    expect(plan.remove).toEqual(['i']);
    expect(plan.add).toHaveLength(3);
  });

  it('아무것도 없으면 기본 카테고리를 전부 만든다', () => {
    const plan = planCategoryReset([]);
    expect(plan.add).toHaveLength(DEFAULT_CATEGORIES.length);
    expect(plan.add.filter((c) => c.type === 'INCOME').map((c) => c.sortOrder)).toEqual([0, 1, 2]);
  });
});
