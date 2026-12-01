import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Colors } from '@/constants/colors';
import { repositories } from '@/data/repositories';
import type { ResetCounts } from '@/data/repositories/ResetRepository';
import type { ResetScope } from '@/domain/reset';
import { useBackupStore } from '@/store/backupStore';

type Item = {
  scope: ResetScope;
  title: string;
  /** 지금 지워질 양 */
  amount: (c: ResetCounts) => string;
  /** 무엇이 지워지고 무엇이 남는지 */
  detail: string;
  /** 지울 것이 없으면 누를 수 없다 */
  empty: (c: ResetCounts) => boolean;
};

const ITEMS: Item[] = [
  {
    scope: 'TRANSACTIONS',
    title: '내역 초기화',
    amount: (c) =>
      `거래 ${c.transactions}건` + (c.retrospectives > 0 ? ` · 회고 메모 ${c.retrospectives}개` : ''),
    detail: '모든 거래와 회고 메모를 지웁니다. 계좌, 자동이체, 카테고리는 남고, 계좌 잔액은 초기 잔액으로 돌아갑니다.',
    empty: (c) => c.transactions === 0 && c.retrospectives === 0,
  },
  {
    scope: 'RECURRINGS',
    title: '자동이체 초기화',
    amount: (c) =>
      `자동이체 ${c.recurrings}개` + (c.recurringGroups > 0 ? ` · 그룹 ${c.recurringGroups}개` : ''),
    detail: '자동이체와 그룹을 모두 지웁니다. 이미 기록된 거래는 남고, 거래의 자동이체 표시만 없어집니다.',
    empty: (c) => c.recurrings === 0 && c.recurringGroups === 0,
  },
  {
    scope: 'CATEGORIES',
    title: '카테고리 초기화',
    amount: (c) => `직접 만든 카테고리 ${c.customCategories}개`,
    detail:
      '카테고리를 처음 설치했을 때의 기본값으로 되돌립니다. 지워진 카테고리로 적은 거래는 그 이름으로 계속 보입니다.',
    // 직접 만든 것이 없어도 지운 기본 카테고리·아이콘·순서를 되돌릴 수 있어 항상 누를 수 있다
    empty: () => false,
  },
];

const ALL: Item = {
  scope: 'ALL',
  title: '전체 초기화',
  amount: () => '내역 · 자동이체 · 카테고리',
  detail: '위 세 가지를 한 번에 초기화합니다. 계좌는 남습니다.',
  empty: () => false,
};

const FACTORY: Item = {
  scope: 'FACTORY',
  title: '앱 처음 상태로',
  amount: (c) => `계좌 ${c.accounts}개 포함 모든 데이터`,
  detail: '계좌까지 모두 지워 앱을 처음 설치했을 때로 되돌립니다. 기본 카테고리만 남습니다.',
  empty: () => false,
};

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** 데이터 초기화: 내역 / 자동이체 / 카테고리를 따로, 한 번에, 또는 계좌까지 지워 처음 상태로. 지우기 전에 자동 백업한다 */
export default function ResetScreen() {
  const reset = useBackupStore((s) => s.reset);
  const [counts, setCounts] = useState<ResetCounts | null>(null);
  const [busy, setBusy] = useState(false);

  const loadCounts = useCallback(() => {
    repositories.reset.counts().then(setCounts).catch(console.error);
  }, []);
  useFocusEffect(loadCounts);

  const run = async (item: Item) => {
    setBusy(true);
    try {
      await reset(item.scope);
      Alert.alert('초기화했습니다', '되돌리려면 백업 · 복원의 자동 백업에서 복원할 수 있습니다.');
    } catch (e) {
      console.error(e);
      Alert.alert('초기화하지 못했습니다', `기존 데이터는 그대로입니다.\n${errorMessage(e)}`);
    } finally {
      setBusy(false);
      loadCounts();
    }
  };

  const confirm = (item: Item) => {
    if (!counts) return;
    const ask = (title: string, message: string, onYes: () => void) =>
      Alert.alert(title, message, [
        { text: '취소', style: 'cancel' },
        { text: '초기화', style: 'destructive', onPress: onYes },
      ]);
    const parts = ITEMS.map((i) => i.amount(counts)).join('\n');
    const summary =
      item.scope === 'ALL'
        ? parts
        : item.scope === 'FACTORY'
          ? `계좌 ${counts.accounts}개\n${parts}`
          : item.amount(counts);
    const again: Partial<Record<ResetScope, [string, string]>> = {
      ALL: ['정말 전체를 초기화할까요?', '내역, 자동이체, 카테고리가 모두 지워집니다.'],
      FACTORY: ['정말 처음 상태로 되돌릴까요?', '계좌를 포함한 모든 데이터가 지워집니다.'],
    };
    const second = again[item.scope];
    ask(
      item.scope === 'FACTORY' ? '앱을 처음 상태로 되돌릴까요?' : `${item.title}할까요?`,
      `${summary}\n\n${item.detail}\n\n지금 데이터는 먼저 자동 백업됩니다.`,
      // 한 번에 많이 지우는 두 가지는 한 번 더 묻는다
      second ? () => ask(second[0], second[1], () => run(item)) : () => run(item)
    );
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Text style={styles.notice}>
        초기화하기 직전의 데이터는 자동으로 백업되어, 백업 · 복원 화면에서 되돌릴 수 있습니다 (최근 3개까지 보관).
      </Text>

      {ITEMS.map((item) => (
        <ResetRow key={item.scope} item={item} counts={counts} busy={busy} onPress={() => confirm(item)} />
      ))}

      <View style={styles.gap} />
      <ResetRow item={ALL} counts={counts} busy={busy} onPress={() => confirm(ALL)} strong />
      <ResetRow item={FACTORY} counts={counts} busy={busy} onPress={() => confirm(FACTORY)} strong />

      {busy && <ActivityIndicator style={{ marginTop: 16 }} color={Colors.primary} />}
    </ScrollView>
  );
}

function ResetRow({
  item,
  counts,
  busy,
  onPress,
  strong = false,
}: {
  item: Item;
  counts: ResetCounts | null;
  busy: boolean;
  onPress: () => void;
  strong?: boolean;
}) {
  const disabled = busy || !counts || item.empty(counts);
  return (
    <View style={styles.card}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={styles.title}>{item.title}</Text>
        <Text style={styles.amount}>{counts ? item.amount(counts) : ' '}</Text>
        <Text style={styles.detail}>{item.detail}</Text>
      </View>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        style={({ pressed }) => [
          styles.btn,
          strong && styles.btnStrong,
          disabled && { opacity: 0.35 },
          pressed && { opacity: 0.6 },
        ]}
        accessibilityRole="button"
        accessibilityLabel={item.title}
      >
        <Text style={[styles.btnText, strong && styles.btnTextStrong]}>초기화</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  container: { padding: 16, gap: 12, paddingBottom: 40 },
  notice: { fontSize: 13, lineHeight: 19, color: Colors.textSecondary, marginBottom: 4 },
  gap: { height: 8 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    backgroundColor: Colors.surface,
  },
  title: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary },
  amount: { fontSize: 13, fontWeight: '600', color: Colors.textPrimary },
  detail: { fontSize: 12, lineHeight: 17, color: Colors.textSecondary },
  btn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.danger,
    backgroundColor: Colors.background,
  },
  btnStrong: { backgroundColor: Colors.danger },
  btnText: { fontSize: 14, fontWeight: '700', color: Colors.danger },
  btnTextStrong: { color: '#fff' },
});
