import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Colors } from '@/constants/colors';
import { formatWon } from '@/domain/money';
import type { BudgetLine, BudgetStatus } from '@/domain/budget';

type Props = {
  status: BudgetStatus;
  /** 이번 달을 보고 있을 때만: 남은 예산을 남은 날로 나눈 하루치 */
  allowance: { daysLeft: number; perDay: number } | null;
  categoryLabel: (categoryId: string) => string;
};

/** 통계 탭의 예산 카드: 전체 예산과 카테고리별 예산의 사용 막대. 누르면 예산 화면으로 */
export function BudgetCard({ status, allowance, categoryLabel }: Props) {
  const { total, categories } = status;
  return (
    <Pressable
      onPress={() => router.push('/budget')}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}
    >
      <View style={styles.head}>
        <Text style={styles.title}>예산</Text>
        <Text style={styles.edit}>수정 ›</Text>
      </View>

      {total && (
        <View style={styles.block}>
          <View style={styles.row}>
            <Text style={styles.remainLabel}>{total.over ? '예산 초과' : '남은 예산'}</Text>
            <Text style={[styles.remain, total.over && { color: Colors.impulse }]}>
              {formatWon(Math.abs(total.remaining))}원
            </Text>
          </View>
          <Bar line={total} />
          <Text style={styles.sub}>
            {formatWon(total.budget)}원 중 {formatWon(total.spent)}원 사용
            {allowance && ` · ${allowance.daysLeft}일 남음, 하루 ${formatWon(allowance.perDay)}원`}
          </Text>
        </View>
      )}

      {categories.map((c) => (
        <View key={c.categoryId} style={styles.block}>
          <View style={styles.row}>
            <Text style={styles.catLabel} numberOfLines={1}>
              {categoryLabel(c.categoryId!)}
            </Text>
            <Text style={[styles.catValue, c.over && { color: Colors.impulse }]}>
              {c.over
                ? `${formatWon(-c.remaining)}원 초과`
                : `${formatWon(c.remaining)}원 남음`}
            </Text>
          </View>
          <Bar line={c} />
          <Text style={styles.sub}>
            {formatWon(c.budget)}원 중 {formatWon(c.spent)}원
          </Text>
        </View>
      ))}
    </Pressable>
  );
}

function Bar({ line }: { line: BudgetLine }) {
  // 80%를 넘기면 주의색, 넘기면 초과색
  const color = line.over ? Colors.impulse : line.ratio >= 0.8 ? Colors.expense : Colors.primary;
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${Math.min(line.ratio, 1) * 100}%`, backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 12, padding: 16, borderRadius: 12, backgroundColor: Colors.surface, gap: 14 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 14, fontWeight: '700', color: Colors.textSecondary },
  edit: { fontSize: 13, fontWeight: '600', color: Colors.primary },
  block: { gap: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  remainLabel: { fontSize: 14, fontWeight: '600', color: Colors.textPrimary },
  remain: { fontSize: 20, fontWeight: '800', color: Colors.primaryDark },
  catLabel: { flex: 1, fontSize: 14, fontWeight: '600', color: Colors.textPrimary },
  catValue: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  track: { height: 8, borderRadius: 4, backgroundColor: Colors.border, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  sub: { fontSize: 12, color: Colors.textSecondary },
});
