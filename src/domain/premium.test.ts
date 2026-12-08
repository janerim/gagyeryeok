import { describe, expect, it } from 'vitest';
import { canAddRecurring, canViewRetro, FREE_RECURRING_LIMIT } from './premium';

describe('canAddRecurring', () => {
  it('무료는 한도 전까지만 새로 등록', () => {
    expect(canAddRecurring(false, 0)).toBe(true);
    expect(canAddRecurring(false, FREE_RECURRING_LIMIT - 1)).toBe(true);
    expect(canAddRecurring(false, FREE_RECURRING_LIMIT)).toBe(false);
    expect(canAddRecurring(false, FREE_RECURRING_LIMIT + 3)).toBe(false);
  });

  it('프리미엄은 제한 없음', () => {
    expect(canAddRecurring(true, FREE_RECURRING_LIMIT + 100)).toBe(true);
  });
});

describe('canViewRetro', () => {
  it('무료는 이번 주 주간 회고만', () => {
    expect(canViewRetro(false, 'WEEK', true)).toBe(true);
    expect(canViewRetro(false, 'WEEK', false)).toBe(false);
    expect(canViewRetro(false, 'MONTH', true)).toBe(false);
    expect(canViewRetro(false, 'MONTH', false)).toBe(false);
  });

  it('프리미엄은 전부', () => {
    expect(canViewRetro(true, 'WEEK', false)).toBe(true);
    expect(canViewRetro(true, 'MONTH', true)).toBe(true);
    expect(canViewRetro(true, 'MONTH', false)).toBe(true);
  });
});
