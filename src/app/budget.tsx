import { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Colors } from '@/constants/colors';
import { AmountInput } from '@/components/common/AmountInput';
import { FormFooter } from '@/components/common/FormFooter';
import { PremiumLock } from '@/components/common/PremiumLock';
import { categoryBudgetExcess } from '@/domain/budget';
import { formatWon } from '@/domain/money';
import { useKeyboardInset } from '@/hooks/useKeyboardInset';
import { useBudgetStore } from '@/store/budgetStore';
import { useCategoryStore } from '@/store/categoryStore';
import { usePremiumStore } from '@/store/premiumStore';
import type { Budget } from '@/types';

const TOTAL = '__total__';

/**
 * 예산 설정: 한 달 전체 예산과 카테고리별 예산. 매달 같은 금액으로 적용된다.
 * 비워 두면(0원) 그 예산은 없는 것으로 본다
 */
export default function BudgetScreen() {
  const isPremium = usePremiumStore((s) => s.isPremium);
  const { budgets, save } = useBudgetStore();
  const categories = useCategoryStore((s) => s.categories);
  const expenseCategories = useMemo(() => categories.filter((c) => c.type === 'EXPENSE'), [categories]);
  const keyboard = useKeyboardInset();
  const [saving, setSaving] = useState(false);

  const [amounts, setAmounts] = useState<Record<string, number>>({});
  useEffect(() => {
    setAmounts(Object.fromEntries(budgets.map((b) => [b.categoryId ?? TOTAL, b.amount])));
  }, [budgets]);

  const draft: Budget[] = useMemo(
    () => [
      { categoryId: null, amount: amounts[TOTAL] ?? 0 },
      ...expenseCategories.map((c) => ({ categoryId: c.id, amount: amounts[c.id] ?? 0 })),
    ],
    [amounts, expenseCategories]
  );
  const excess = categoryBudgetExcess(draft);

  const onSave = async () => {
    setSaving(true);
    try {
      await save(draft);
      router.back();
    } catch (e: any) {
      Alert.alert('저장 실패', e?.message ?? String(e));
    } finally {
      setSaving(false);
    }
  };

  if (!isPremium) {
    return (
      <View style={styles.screen}>
        <View style={styles.container}>
          <PremiumLock
            title="예산"
            desc="한 달 예산과 카테고리별 예산을 세우면, 통계와 홈에서 남은 돈과 하루에 쓸 수 있는 돈을 보여 줍니다."
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingBottom: keyboard.bottom }]}>
      <ScrollView
        ref={keyboard.scrollRef}
        onScroll={keyboard.onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <View>
          <Text style={styles.sectionTitle}>한 달 예산</Text>
          <AmountInput value={amounts[TOTAL] ?? 0} onChange={(v) => setAmounts((a) => ({ ...a, [TOTAL]: v }))} />
          <Text style={styles.hint}>
            한 달 동안 쓸 지출 전체. 자동이체로 나가는 지출도 포함해요. 계좌 간 이체와 '지출 합계에서 제외'한
            자동이체는 세지 않아요.
          </Text>
        </View>

        <View>
          <Text style={styles.sectionTitle}>카테고리별 예산 (선택)</Text>
          <Text style={styles.hint}>관리하고 싶은 카테고리만 적어 두세요. 비워 두면 예산 없이 둡니다.</Text>
          {expenseCategories.map((c) => (
            <View key={c.id} style={styles.row}>
              <Text style={styles.rowLabel} numberOfLines={1}>
                {c.icon ? `${c.icon} ` : ''}
                {c.name}
              </Text>
              <View style={styles.rowInput}>
                <AmountInput
                  value={amounts[c.id] ?? 0}
                  onChange={(v) => setAmounts((a) => ({ ...a, [c.id]: v }))}
                />
              </View>
            </View>
          ))}
          {excess > 0 && (
            <Text style={styles.warn}>
              카테고리별 예산의 합이 한 달 예산보다 {formatWon(excess)}원 많아요.
            </Text>
          )}
        </View>
      </ScrollView>

      <FormFooter saveLabel="저장" onSave={onSave} saving={saving} keyboardOpen={keyboard.bottom > 0} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  container: { padding: 16, gap: 24, paddingBottom: 40 },
  sectionTitle: { marginBottom: 8, fontSize: 13, fontWeight: '700', color: Colors.textSecondary },
  hint: { marginTop: 6, fontSize: 12, lineHeight: 17, color: Colors.textSecondary },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 },
  rowLabel: { flex: 1, fontSize: 15, fontWeight: '600', color: Colors.textPrimary },
  rowInput: { width: 170 },
  warn: { marginTop: 12, fontSize: 13, color: Colors.impulse },
});
