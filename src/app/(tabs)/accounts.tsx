import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import ReorderableList, {
  reorderItems,
  useReorderableDrag,
  type ReorderableListReorderEvent,
} from 'react-native-reorderable-list';
import { Colors } from '@/constants/colors';
import { ACCOUNT_TYPE_LABELS } from '@/constants/labels';
import { repositories } from '@/data/repositories';
import { computeBalance, totalBalance, type AccountSums } from '@/domain/balance';
import { formatWon } from '@/domain/money';
import { ScreenHeader, headerButtonStyles as hb } from '@/components/common/ScreenHeader';
import { useShallow } from 'zustand/react/shallow';
import { selectVisibleAccounts, useAccountStore } from '@/store/accountStore';
import { useTransactionStore } from '@/store/transactionStore';
import type { Account } from '@/types';

/**
 * 계좌 탭: 계좌별 현재 잔액. 계좌를 누르면 그 계좌로 필터된 내역 탭으로 이동.
 * 편집을 누르면 ≡ 손잡이를 끌어 순서를 바꾼다 (입력 화면의 계좌 칩 순서도 같이 바뀐다)
 */
export default function AccountsScreen() {
  const accounts = useAccountStore(useShallow(selectVisibleAccounts));
  const reorder = useAccountStore((s) => s.reorder);
  // 거래가 추가·수정되면 items가 바뀌므로 잔액도 다시 계산한다
  const txItems = useTransactionStore((s) => s.items);
  const [sums, setSums] = useState<Map<string, AccountSums>>(new Map());
  const [editing, setEditing] = useState(false);
  // 드래그 직후 저장이 끝나기 전까지 화면이 되돌아가지 않도록 순서를 로컬에 둔다
  const [list, setList] = useState(accounts);
  useEffect(() => setList(accounts), [accounts]);

  useFocusEffect(
    useCallback(() => {
      repositories.transaction.sumsByAccount().then(setSums).catch(console.error);
    }, [txItems])
  );

  const onReorder = ({ from, to }: ReorderableListReorderEvent) => {
    const next = reorderItems(list, from, to);
    setList(next);
    reorder(next.map((a) => a.id)).catch(console.error);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader
        left="계좌"
        right={
          editing ? (
            <Pressable onPress={() => setEditing(false)} style={[hb.btn, hb.btnPrimary]}>
              <Text style={[hb.text, { color: '#fff' }]}>완료</Text>
            </Pressable>
          ) : (
            <>
              <Pressable onPress={() => router.push('/recurring')} style={hb.btn}>
                <Text style={hb.text}>자동이체</Text>
              </Pressable>
              <Pressable onPress={() => router.push('/settings/accounts')} style={hb.btn}>
                <Text style={hb.text}>관리</Text>
              </Pressable>
              {accounts.length > 1 && (
                <Pressable onPress={() => setEditing(true)} style={hb.btn}>
                  <Text style={hb.text}>편집</Text>
                </Pressable>
              )}
            </>
          )
        }
      />
      <ReorderableList
        data={list}
        keyExtractor={(a) => a.id}
        onReorder={onReorder}
        contentContainerStyle={styles.list}
        // 숨김이 아닌 계좌 전체의 합계 (카드 포함)
        ListHeaderComponent={
          accounts.length > 0 ? (
            <View style={styles.total}>
              <Text style={styles.totalLabel}>{editing ? '≡ 를 끌어 순서를 바꿔요' : '전체 합계'}</Text>
              {!editing && <BalanceText amount={totalBalance(accounts, sums)} />}
            </View>
          ) : undefined
        }
        renderItem={({ item }) => (
          <AccountRow
            item={item}
            editing={editing}
            balance={computeBalance(item.initialBalance, sums.get(item.id))}
          />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>등록된 계좌가 없습니다.</Text>
            <Pressable onPress={() => router.push('/account-form')} style={styles.emptyBtn}>
              <Text style={styles.emptyBtnText}>계좌 추가</Text>
            </Pressable>
          </View>
        }
      />
    </SafeAreaView>
  );
}

function AccountRow({
  item,
  editing,
  balance,
}: {
  item: Account;
  editing: boolean;
  balance: number;
}) {
  const drag = useReorderableDrag();
  return (
    <Pressable
      disabled={editing}
      onPress={() => router.navigate({ pathname: '/history', params: { accountId: item.id } })}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: Colors.surface }]}
    >
      <View style={{ flex: 1 }}>
        <View style={styles.nameRow}>
          <Text style={styles.name}>{item.name}</Text>
          {item.purpose ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{item.purpose}</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.type}>{ACCOUNT_TYPE_LABELS[item.type]}</Text>
      </View>
      <BalanceText amount={balance} />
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

function BalanceText({ amount }: { amount: number }) {
  return (
    <Text style={[styles.balance, amount < 0 && { color: Colors.expense }]}>
      {formatWon(amount)}원
    </Text>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  list: { paddingHorizontal: 16, paddingBottom: 24 },
  total: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
    padding: 14,
    borderRadius: 12,
    backgroundColor: Colors.surface,
  },
  totalLabel: { fontSize: 14, fontWeight: '600', color: Colors.textSecondary },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.background,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontSize: 16, fontWeight: '600', color: Colors.textPrimary },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    backgroundColor: Colors.primaryLight,
  },
  badgeText: { fontSize: 12, color: Colors.primaryDark, fontWeight: '600' },
  type: { marginTop: 2, fontSize: 13, color: Colors.textSecondary },
  balance: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary, marginLeft: 12 },
  handle: { width: 32, height: 36, marginLeft: 6, alignItems: 'center', justifyContent: 'center' },
  handleText: { fontSize: 22, color: Colors.textSecondary },
  empty: { alignItems: 'center', paddingTop: 80, gap: 12 },
  emptyText: { color: Colors.textSecondary, fontSize: 14 },
  emptyBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: Colors.primary,
  },
  emptyBtnText: { color: '#fff', fontWeight: '600' },
});
