import type { Recurring, RecurringGroup } from '@/types';

type Item = Pick<Recurring, 'id' | 'groupId'>;
type Group = Pick<RecurringGroup, 'id' | 'name'>;

export type RecurringSection<T extends Item, G extends Group> = {
  /** null 은 미분류 (그룹이 없거나, 지워진 그룹에 있던 것) */
  group: G | null;
  items: T[];
};

/**
 * 자동이체 목록을 그룹별로 나눈다. 그룹은 정해 둔 순서대로, 미분류는 맨 아래.
 * items 는 목록 순서대로 들어온다고 보고 그 순서를 유지한다.
 * includeEmpty: 비어 있는 그룹도 넣는다 (편집 중에는 빈 그룹으로도 끌어다 놓을 수 있어야 한다)
 */
export function groupRecurrings<T extends Item, G extends Group>(
  items: T[],
  groups: G[],
  includeEmpty = false
): RecurringSection<T, G>[] {
  const known = new Set(groups.map((g) => g.id));
  const sections: RecurringSection<T, G>[] = groups.map((group) => ({
    group,
    items: items.filter((r) => r.groupId === group.id),
  }));
  const ungrouped = items.filter((r) => !r.groupId || !known.has(r.groupId));
  // 그룹이 하나도 없으면 미분류 머리글 없이 그냥 목록이다
  if (ungrouped.length > 0 || (includeEmpty && groups.length > 0)) {
    sections.push({ group: null, items: ungrouped });
  }
  return includeEmpty ? sections : sections.filter((s) => s.items.length > 0);
}

export type RecurringListRow<T extends Item, G extends Group> =
  | { kind: 'header'; key: string; group: G | null }
  | { kind: 'item'; key: string; item: T };

/** 그룹 머리글과 자동이체를 한 줄씩 편 목록. 그룹이 없으면 머리글 없이 자동이체만 */
export function flattenSections<T extends Item, G extends Group>(
  sections: RecurringSection<T, G>[],
  withHeaders: boolean
): RecurringListRow<T, G>[] {
  const rows: RecurringListRow<T, G>[] = [];
  for (const s of sections) {
    if (withHeaders) rows.push({ kind: 'header', key: `group:${s.group?.id ?? ''}`, group: s.group });
    for (const item of s.items) rows.push({ kind: 'item', key: item.id, item });
  }
  return rows;
}

/**
 * 끌어서 옮긴 뒤의 목록에서 각 자동이체의 새 순서와 그룹을 읽는다.
 * 그룹은 바로 위에 있는 머리글을 따른다. 맨 위 머리글보다 위에 놓으면 첫 그룹에 넣는다.
 */
export function readReorderedRows<T extends Item, G extends Group>(
  rows: RecurringListRow<T, G>[]
): { id: string; groupId: string | null }[] {
  const headers = rows.filter((r) => r.kind === 'header');
  // 머리글이 없으면(그룹이 없는 목록) 그룹은 건드리지 않는다
  let current: string | null | undefined = headers.length > 0 ? headers[0].group?.id ?? null : undefined;
  const out: { id: string; groupId: string | null }[] = [];
  for (const row of rows) {
    if (row.kind === 'header') current = row.group?.id ?? null;
    else out.push({ id: row.item.id, groupId: current === undefined ? row.item.groupId : current });
  }
  return out;
}
