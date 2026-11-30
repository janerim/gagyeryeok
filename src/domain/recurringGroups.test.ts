import { describe, expect, it } from 'vitest';
import { flattenSections, groupRecurrings, readReorderedRows } from './recurringGroups';

const groups = [
  { id: 'fixed', name: '고정비' },
  { id: 'sub', name: '구독' },
];
const item = (id: string, groupId: string | null) => ({ id, groupId });
const items = [item('netflix', 'sub'), item('rent', 'fixed'), item('gym', null), item('phone', 'fixed')];

describe('groupRecurrings', () => {
  it('그룹 순서대로 나누고 미분류는 맨 아래, 안의 순서는 유지', () => {
    expect(groupRecurrings(items, groups).map((s) => [s.group?.id ?? null, s.items.map((i) => i.id)])).toEqual([
      ['fixed', ['rent', 'phone']],
      ['sub', ['netflix']],
      [null, ['gym']],
    ]);
  });

  it('빈 그룹은 빼고, 편집 중에는 넣는다', () => {
    const only = [item('rent', 'fixed')];
    expect(groupRecurrings(only, groups).map((s) => s.group?.id ?? null)).toEqual(['fixed']);
    expect(groupRecurrings(only, groups, true).map((s) => s.group?.id ?? null)).toEqual(['fixed', 'sub', null]);
  });

  it('지워진 그룹에 있던 것은 미분류', () => {
    const sections = groupRecurrings([item('old', 'deleted-group')], groups);
    expect(sections).toEqual([{ group: null, items: [item('old', 'deleted-group')] }]);
  });

  it('그룹이 없으면 미분류 하나', () => {
    expect(groupRecurrings(items, [], true)).toEqual([{ group: null, items }]);
    expect(groupRecurrings([], [], true)).toEqual([]);
  });
});

describe('readReorderedRows', () => {
  const rows = flattenSections(groupRecurrings(items, groups, true), true);

  it('편 목록은 머리글과 자동이체가 번갈아', () => {
    expect(rows.map((r) => r.key)).toEqual(['group:fixed', 'rent', 'phone', 'group:sub', 'netflix', 'group:', 'gym']);
  });

  it('옮기지 않으면 그룹별 순서 그대로', () => {
    expect(readReorderedRows(rows)).toEqual([
      { id: 'rent', groupId: 'fixed' },
      { id: 'phone', groupId: 'fixed' },
      { id: 'netflix', groupId: 'sub' },
      { id: 'gym', groupId: null },
    ]);
  });

  it('다른 머리글 아래로 옮기면 그 그룹이 된다', () => {
    // gym 을 구독 머리글 바로 아래로, phone 을 미분류로
    const moved = [rows[0], rows[1], rows[3], rows[6], rows[4], rows[5], rows[2]];
    expect(readReorderedRows(moved)).toEqual([
      { id: 'rent', groupId: 'fixed' },
      { id: 'gym', groupId: 'sub' },
      { id: 'netflix', groupId: 'sub' },
      { id: 'phone', groupId: null },
    ]);
  });

  it('맨 위 머리글보다 위에 놓으면 첫 그룹', () => {
    const moved = [rows[6], ...rows.slice(0, 6)];
    expect(readReorderedRows(moved)[0]).toEqual({ id: 'gym', groupId: 'fixed' });
  });

  it('머리글이 없는 목록은 순서만 바꾼다', () => {
    const flat = flattenSections(groupRecurrings(items, [], true), false);
    expect(readReorderedRows([flat[2], flat[0], flat[1], flat[3]])).toEqual([
      { id: 'gym', groupId: null },
      { id: 'netflix', groupId: 'sub' },
      { id: 'rent', groupId: 'fixed' },
      { id: 'phone', groupId: 'fixed' },
    ]);
  });
});
