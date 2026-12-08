import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { format, getISODay, parseISO } from 'date-fns';
import { Colors } from '@/constants/colors';
import { NECESSITY_LABELS } from '@/constants/labels';
import { formatWon } from '@/domain/money';
import { WEEKDAY_NAMES } from '@/domain/recurring';
import type { Category, Transaction } from '@/types';

type Props = {
  tx: Transaction;
  accountName: Map<string, string>;
  categoryById: Map<string, Category>;
  onPress: () => void;
  /** 날짜가 섞인 목록(회고)에서 둘째 줄 앞에 `11/20 (금)` 을 붙인다 */
  showDate?: boolean;
};

const describe = (t: Transaction, accountName: Map<string, string>, categoryById: Map<string, Category>) => {
  if (t.type === 'TRANSFER') {
    return `${accountName.get(t.accountId) ?? '?'} → ${accountName.get(t.toAccountId ?? '') ?? '?'}`;
  }
  const c = t.categoryId ? categoryById.get(t.categoryId) : undefined;
  return c ? `${c.icon ? c.icon + ' ' : ''}${c.name}` : '카테고리 없음';
};

const dateLabel = (date: string) => {
  const d = parseISO(date);
  return `${format(d, 'M/d')} (${WEEKDAY_NAMES[getISODay(d) - 1]})`;
};

const amountText = (t: Transaction) => {
  const n = formatWon(t.amount);
  if (t.type === 'EXPENSE') return `-${n}`;
  if (t.type === 'INCOME') return `+${n}`;
  return n;
};

const amountColor = (t: Transaction) =>
  // 합계에서 뺀 지출은 이체처럼 회색으로 (지출 합계의 빨강과 구분)
  t.type === 'EXPENSE' && t.excludeFromSpending
    ? Colors.transfer
    : t.type === 'EXPENSE' ? Colors.expense : t.type === 'INCOME' ? Colors.income : Colors.transfer;

/** 거래 한 줄: 카테고리(이체는 계좌 → 계좌)와 자동이체·필수/충동 배지, 계좌·메모, 리뷰, 금액 */
export function TransactionRow({ tx, accountName, categoryById, onPress, showDate = false }: Props) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: Colors.surface }]}
    >
      <View style={{ flex: 1 }}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>
            {describe(tx, accountName, categoryById)}
          </Text>
          {tx.recurringId && (
            <View style={styles.badge}>
              <Ionicons name="repeat" size={11} color={Colors.primaryDark} />
              <Text style={styles.badgeText}>자동이체</Text>
            </View>
          )}
          {tx.type === 'EXPENSE' && tx.excludeFromSpending && (
            <View style={[styles.badge, { backgroundColor: Colors.surface }]}>
              <Text style={[styles.badgeText, { color: Colors.textSecondary }]}>합계 제외</Text>
            </View>
          )}
          {tx.necessity && (
            <View style={[styles.badge, tx.necessity === 'IMPULSE' ? styles.impulse : styles.needed]}>
              <Text
                style={[styles.badgeText, tx.necessity === 'IMPULSE' ? styles.impulseText : styles.neededText]}
              >
                {NECESSITY_LABELS[tx.necessity]}
              </Text>
            </View>
          )}
        </View>
        <Text style={styles.sub} numberOfLines={1}>
          {[
            showDate ? dateLabel(tx.date) : null,
            tx.type === 'TRANSFER' ? null : accountName.get(tx.accountId) ?? '?',
            tx.memo,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {tx.review && (
          <Text style={styles.review} numberOfLines={1}>
            “{tx.review}”
          </Text>
        )}
      </View>
      <Text style={[styles.amount, { color: amountColor(tx) }]}>{amountText(tx)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: Colors.background,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { flexShrink: 1, fontSize: 15, fontWeight: '600', color: Colors.textPrimary },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: Colors.primaryLight,
  },
  badgeText: { fontSize: 11, fontWeight: '700', color: Colors.primaryDark },
  needed: { backgroundColor: Colors.surface },
  neededText: { color: Colors.textSecondary },
  impulse: { backgroundColor: Colors.impulseLight },
  impulseText: { color: Colors.impulse },
  sub: { marginTop: 2, fontSize: 12, color: Colors.textSecondary },
  review: { marginTop: 2, fontSize: 12, fontStyle: 'italic', color: Colors.textSecondary },
  amount: { fontSize: 16, fontWeight: '700', marginLeft: 12 },
});
