import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { format, parseISO } from 'date-fns';
import ReorderableList, {
  reorderItems,
  useReorderableDrag,
  type ReorderableListReorderEvent,
} from 'react-native-reorderable-list';
import { Colors } from '@/constants/colors';
import { formatWon } from '@/domain/money';
import { monthTotalsByType, nextOccurrence, scheduleLabel } from '@/domain/recurring';
import {
  flattenSections,
  groupRecurrings,
  readReorderedRows,
  type RecurringListRow,
} from '@/domain/recurringGroups';
import { useAccountStore } from '@/store/accountStore';
import { useCategoryStore } from '@/store/categoryStore';
import { canAddRecurring, FREE_RECURRING_LIMIT } from '@/domain/premium';
import { usePremiumStore } from '@/store/premiumStore';
import { useRecurringGroupStore } from '@/store/recurringGroupStore';
import { useRecurringStore } from '@/store/recurringStore';
import type { Recurring, RecurringGroup } from '@/types';

type Row = RecurringListRow<Recurring, RecurringGroup>;
type GroupTotals = { expense: number; transfer: number; income: number; count: number };

/**
 * 자동이체 목록: 이번 달 합계, 그룹별로 묶은 항목(주기·계좌·다음 출금일).
 * 편집을 누르면 ≡ 손잡이를 끌어 순서를 바꾸고, 다른 그룹 머리글 아래로 옮기면 그 그룹이 된다
 */
export default function RecurringScreen() {
  const items = useRecurringStore((s) => s.items);
  const reorder = useRecurringStore((s) => s.reorder);
  const groups = useRecurringGroupStore((s) => s.groups);
  const collapsed = useRecurringGroupStore((s) => s.collapsed);
  const toggleCollapsed = useRecurringGroupStore((s) => s.toggleCollapsed);
  const accounts = useAccountStore((s) => s.accounts);
  const categories = useCategoryStore((s) => s.categories);
  const [editing, setEditing] = useState(false);
  const isPremium = usePremiumStore((s) => s.isPremium);

  const accountName = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const today = format(new Date(), 'yyyy-MM-dd');
  // 지출만 "나가는 돈"으로 센다. 내 계좌 사이 이체와 들어오는 돈(수입)은 따로 보여 준다
  const month = today.slice(0, 7);
  const total = monthTotalsByType(items, month);

  // 편집 중에는 빈 그룹도 보여야 그 그룹으로 끌어다 놓을 수 있다. 그룹이 없으면 머리글 없는 목록
  const rows = useMemo(
    () => flattenSections(groupRecurrings(items, groups, editing), groups.length > 0),
    [items, groups, editing]
  );
  // 접어 둔 그룹의 항목은 감춘다. 편집 중에는 끌어다 놓을 수 있게 전부 편다
  const visibleRows = useMemo(() => {
    if (editing) return rows;
    const out: Row[] = [];
    let hidden = false;
    for (const row of rows) {
      if (row.kind === 'header') {
        hidden = !!collapsed[row.key];
        out.push(row);
      } else if (!hidden) out.push(row);
    }
    return out;
  }, [rows, editing, collapsed]);
  // 드래그 직후 저장이 끝나기 전까지 화면이 되돌아가지 않도록 순서를 로컬에 둔다
  const [list, setList] = useState(visibleRows);
  useEffect(() => setList(visibleRows), [visibleRows]);

  /** 머리글에 보여줄 그 그룹의 이번 달 합계와 개수. 편집 중에는 머리글 아래에 지금 놓여 있는 항목 기준 */
  const groupTotals = useMemo(() => {
    const map = new Map<string, GroupTotals>();
    let members: Recurring[] = [];
    let key: string | null = null;
    const flush = () => {
      if (key === null) return;
      map.set(key, { ...monthTotalsByType(members, month), count: members.length });
    };
    for (const row of editing ? list : rows) {
      if (row.kind === 'header') {
        flush();
        key = row.key;
        members = [];
      } else members.push(row.item);
    }
    flush();
    return map;
  }, [editing, list, rows, month]);

  const onReorder = ({ from, to }: ReorderableListReorderEvent) => {
    const next = reorderItems(list, from, to);
    setList(next);
    reorder(readReorderedRows(next)).catch(console.error);
  };

  const accountText = (r: Recurring) =>
    r.type === 'TRANSFER'
      ? `${accountName.get(r.accountId) ?? '?'} → ${accountName.get(r.toAccountId ?? '') ?? '?'}`
      : accountName.get(r.accountId) ?? '?';

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          headerRight: () =>
            items.length > 0 ? (
              <Pressable onPress={() => setEditing((e) => !e)} hitSlop={8}>
                <Text style={styles.headerBtn}>{editing ? '완료' : '편집'}</Text>
              </Pressable>
            ) : null,
        }}
      />
      <View style={styles.summary}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>이번 달 자동이체 지출</Text>
          <Text style={styles.summaryValue}>{formatWon(total.expense)}원</Text>
        </View>
        {total.transfer > 0 && (
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>이번 달 계좌 간 이체</Text>
            <Text style={[styles.summaryValue, { color: Colors.transfer }]}>
              {formatWon(total.transfer)}원
            </Text>
          </View>
        )}
        {total.income > 0 && (
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>이번 달 자동 입금</Text>
            <Text style={[styles.summaryValue, { color: Colors.income }]}>
              +{formatWon(total.income)}원
            </Text>
          </View>
        )}
      </View>

      <ReorderableList
        data={list}
        keyExtractor={(r) => r.key}
        onReorder={onReorder}
        renderItem={({ item: row }) =>
          row.kind === 'header' ? (
            <GroupHeader
              name={row.group?.name ?? '미분류'}
              totals={groupTotals.get(row.key)}
              collapsed={!editing && !!collapsed[row.key]}
              onPress={editing ? undefined : () => toggleCollapsed(row.key)}
            />
          ) : (
            <RecurringRow
              item={row.item}
              editing={editing}
              icon={
                (row.item.categoryId ? categoryById.get(row.item.categoryId)?.icon : null) ??
                (row.item.type === 'TRANSFER' ? '↔︎' : null)
              }
              sub={`${scheduleLabel(row.item)} · ${accountText(row.item)}${
                row.item.type === 'EXPENSE' && row.item.excludeFromSpending ? ' · 합계 제외' : ''
              }`}
              next={nextOccurrence(row.item, today)}
            />
          )
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>등록된 자동이체가 없습니다.</Text>
            <Text style={styles.emptySub}>구독료, 공과금, 생활비 이체처럼{'\n'}매달 나가는 돈을 등록해 두세요.</Text>
          </View>
        }
      />

      <View style={styles.footer}>
        {editing ? (
          <>
            <Text style={styles.editHint}>
              {groups.length > 0
                ? '≡ 를 끌어 순서를 바꾸고, 다른 그룹 아래로 옮길 수 있어요.'
                : '≡ 를 끌어 순서를 바꿀 수 있어요. 그룹을 만들면 묶어서 볼 수 있어요.'}
            </Text>
            <Pressable
              onPress={() => router.push(isPremium ? '/recurring-groups' : '/premium')}
              style={styles.groupBtn}
            >
              <Text style={styles.groupText}>{isPremium ? '그룹 관리' : '그룹 관리 · 프리미엄'}</Text>
            </Pressable>
          </>
        ) : (
          <>
            {!isPremium && (
              <Text style={styles.editHint}>
                무료는 {FREE_RECURRING_LIMIT}개까지 등록할 수 있어요 ({Math.min(items.length, FREE_RECURRING_LIMIT)}/
                {FREE_RECURRING_LIMIT})
              </Text>
            )}
            <Pressable
              onPress={() => router.push(canAddRecurring(isPremium, items.length) ? '/recurring-form' : '/premium')}
              style={styles.addBtn}
            >
              <Text style={styles.addText}>
                {canAddRecurring(isPremium, items.length) ? '+ 자동이체 추가' : '프리미엄으로 더 등록하기'}
              </Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

function GroupHeader({
  name,
  totals,
  collapsed,
  onPress,
}: {
  name: string;
  totals?: GroupTotals;
  collapsed: boolean;
  /** 없으면(편집 중) 누를 수 없다 */
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.groupHeader, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
      accessibilityState={{ expanded: !collapsed }}
    >
      {onPress && <Text style={styles.groupChevron}>{collapsed ? '▸' : '▾'}</Text>}
      <Text style={styles.groupName} numberOfLines={1}>
        {name}
        {collapsed && totals ? <Text style={styles.groupCount}>  {totals.count}개</Text> : null}
      </Text>
      {totals && totals.income > 0 && (
        <Text style={[styles.groupTotal, { color: Colors.income }]}>+{formatWon(totals.income)}</Text>
      )}
      {/* 내 계좌 사이 이체는 지출과 섞지 않고 회색으로 따로 */}
      {totals && totals.transfer > 0 && (
        <Text style={[styles.groupTotal, { color: Colors.transfer }]}>이체 {formatWon(totals.transfer)}</Text>
      )}
      {totals && (totals.expense > 0 || (totals.income === 0 && totals.transfer === 0)) && (
        <Text style={styles.groupTotal}>{formatWon(totals.expense)}원</Text>
      )}
    </Pressable>
  );
}

function RecurringRow({
  item,
  editing,
  icon,
  sub,
  next,
}: {
  item: Recurring;
  editing: boolean;
  icon: string | null;
  sub: string;
  next: string | null;
}) {
  const drag = useReorderableDrag();
  const color =
    item.type === 'EXPENSE' ? Colors.expense : item.type === 'INCOME' ? Colors.income : Colors.transfer;
  return (
    <Pressable
      disabled={editing}
      onPress={() => router.push({ pathname: '/recurring-form', params: { id: item.id } })}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: Colors.surface }]}
    >
      <View style={{ flex: 1 }}>
        <Text style={styles.name} numberOfLines={1}>
          {icon ? `${icon} ` : ''}
          {item.name}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <View style={styles.right}>
        <Text style={[styles.amount, { color }]}>
          {item.type === 'INCOME' ? '+' : ''}
          {formatWon(item.amount)}
        </Text>
        <Text style={styles.next}>{next ? `다음 ${format(parseISO(next), 'M/d')}` : '종료'}</Text>
      </View>
      {editing && (
        <Pressable
          onPressIn={drag}
          hitSlop={10}
          style={styles.handle}
          accessibilityRole="button"
          accessibilityLabel="순서 변경"
        >
          <Text style={styles.handleText}>≡</Text>
        </Pressable>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  headerBtn: { fontSize: 16, fontWeight: '600', color: Colors.primary },
  summary: {
    margin: 16,
    padding: 14,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    gap: 8,
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryLabel: { fontSize: 14, fontWeight: '600', color: Colors.textSecondary },
  summaryValue: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  // 내역의 날짜 줄과 같은 연한 초록 띠
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: Colors.primaryLight,
  },
  groupChevron: { fontSize: 12, color: Colors.primaryDark, width: 12 },
  groupName: { flex: 1, fontSize: 14, fontWeight: '700', color: Colors.primaryDark },
  groupCount: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  groupTotal: { fontSize: 14, fontWeight: '700', color: Colors.primaryDark },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.background,
  },
  name: { fontSize: 15, fontWeight: '600', color: Colors.textPrimary },
  sub: { marginTop: 2, fontSize: 12, color: Colors.textSecondary },
  right: { alignItems: 'flex-end', marginLeft: 12 },
  amount: { fontSize: 16, fontWeight: '700' },
  next: { marginTop: 2, fontSize: 12, color: Colors.textSecondary },
  handle: { width: 36, height: 36, marginLeft: 8, alignItems: 'center', justifyContent: 'center' },
  handleText: { fontSize: 22, color: Colors.textSecondary },
  empty: { alignItems: 'center', paddingTop: 60, gap: 8 },
  emptyText: { color: Colors.textSecondary, fontSize: 14, fontWeight: '600' },
  emptySub: { color: Colors.textSecondary, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  footer: {
    padding: 16,
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
  },
  editHint: { fontSize: 12, color: Colors.textSecondary, textAlign: 'center' },
  addBtn: {
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: Colors.primary,
    alignItems: 'center',
  },
  addText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  groupBtn: {
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.primary,
    alignItems: 'center',
  },
  groupText: { color: Colors.primary, fontSize: 16, fontWeight: '700' },
});
