import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { format, getISODay, parseISO } from 'date-fns';
import { useShallow } from 'zustand/react/shallow';
import { Colors } from '@/constants/colors';
import { AmountInput } from '@/components/common/AmountInput';
import { Chip } from '@/components/common/Chip';
import { DateStepper } from '@/components/common/DateStepper';
import { Field, inputStyle } from '@/components/common/Field';
import { FormFooter } from '@/components/common/FormFooter';
import { repositories } from '@/data/repositories';
import {
  backdatedStart,
  dueOccurrences,
  nextOccurrence,
  scheduleLabel,
  startAfterCycleChange,
  WEEKDAY_NAMES,
} from '@/domain/recurring';
import { useKeyboardInset } from '@/hooks/useKeyboardInset';
import { selectVisibleAccounts, useAccountStore } from '@/store/accountStore';
import { selectActiveCategories, useCategoryStore } from '@/store/categoryStore';
import { useRecurringGroupStore } from '@/store/recurringGroupStore';
import { PremiumLock } from '@/components/common/PremiumLock';
import { canAddRecurring, FREE_RECURRING_LIMIT } from '@/domain/premium';
import { usePremiumStore } from '@/store/premiumStore';
import { useRecurringStore } from '@/store/recurringStore';
import type { RecurringCycle, RecurringInput, RecurringType, Transaction } from '@/types';

const TYPE_OPTIONS: { key: RecurringType; label: string; color: string }[] = [
  { key: 'EXPENSE', label: '지출', color: Colors.expense },
  { key: 'INCOME', label: '수입', color: Colors.income },
  { key: 'TRANSFER', label: '이체', color: Colors.transfer },
];

const CYCLE_OPTIONS: { key: RecurringCycle; label: string }[] = [
  { key: 'WEEKLY', label: '매주' },
  { key: 'MONTHLY', label: '매월' },
  { key: 'YEARLY', label: '매년' },
];

/** 이번 주기를 가리키는 말 (이미 기록된 거래를 같이 고칠지 물을 때) */
const CURRENT_PERIOD: Record<RecurringCycle, string> = {
  WEEKLY: '이번 주',
  MONTHLY: '이번 달',
  YEARLY: '올해',
};

export default function RecurringFormScreen() {
  // fromTx: 거래 상세의 '이 거래로 자동이체 만들기'에서 넘어온 거래 id
  const { id, fromTx } = useLocalSearchParams<{ id?: string; fromTx?: string }>();
  const isEdit = !!id;
  const existing = useRecurringStore((s) => s.items.find((r) => r.id === id));
  const { add, edit, remove, currentPeriodTransactions, applyToTransactions } = useRecurringStore();
  const accounts = useAccountStore(useShallow(selectVisibleAccounts));

  const today = format(new Date(), 'yyyy-MM-dd');
  const [name, setName] = useState('');
  const [type, setType] = useState<RecurringType>('EXPENSE');
  const [amount, setAmount] = useState(0);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [toAccountId, setToAccountId] = useState<string | null>(null);
  const [cycle, setCycle] = useState<RecurringCycle>('MONTHLY');
  const [billingDayText, setBillingDayText] = useState(String(new Date().getDate()));
  // 매주일 때의 요일 1(월)~7(일). 처음에는 오늘 요일
  const [weekday, setWeekday] = useState(getISODay(new Date()));
  const [startDate, setStartDate] = useState(today);
  const groups = useRecurringGroupStore((s) => s.groups);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [excludeFromSpending, setExcludeFromSpending] = useState(false);
  const isPremium = usePremiumStore((s) => s.isPremium);
  const recurringCount = useRecurringStore((s) => s.items.length);
  const [saving, setSaving] = useState(false);
  const [source, setSource] = useState<Transaction | null>(null);
  const keyboard = useKeyboardInset();

  const isIncome = type === 'INCOME';
  const categories = useCategoryStore(
    useShallow(selectActiveCategories(isIncome ? 'INCOME' : 'EXPENSE'))
  );
  const accountLabel = isIncome ? '입금 계좌' : '출금 계좌';
  const isWeekly = cycle === 'WEEKLY';
  const dayLabel = `${isIncome ? '입금' : '출금'}${isWeekly ? ' 요일' : '일'}`;

  const changeType = (t: RecurringType) => {
    if (t === type) return;
    setType(t);
    setCategoryId(null); // 지출/수입 카테고리가 다르므로 초기화
  };

  // 수정에서 더 촘촘한 주기로 바꾸면 지난 주기가 한꺼번에 기록되므로 시작일을 오늘로 옮긴다
  const changeCycle = (c: RecurringCycle) => {
    if (c === cycle) return;
    setCycle(c);
    if (existing) setStartDate(startAfterCycleChange(existing, c, today));
  };
  const startMoved =
    !!existing && startDate === today && startAfterCycleChange(existing, cycle, today) !== existing.startDate;

  useEffect(() => {
    if (!existing) return;
    setName(existing.name);
    setType(existing.type);
    setAmount(existing.amount);
    setCategoryId(existing.categoryId);
    setAccountId(existing.accountId);
    setToAccountId(existing.toAccountId);
    setCycle(existing.cycle);
    if (existing.cycle === 'WEEKLY') setWeekday(existing.billingDay);
    else setBillingDayText(String(existing.billingDay));
    setStartDate(existing.startDate);
    setGroupId(existing.groupId);
    setExcludeFromSpending(existing.excludeFromSpending);
  }, [existing]);

  // 거래로 만들기: 그 거래 내용으로 채우고, 시작일은 거래 날짜 (오늘까지 빈 주기는 저장할 때 채워진다)
  useEffect(() => {
    if (!fromTx || isEdit) return;
    repositories.transaction.findById(fromTx).then((tx) => {
      if (!tx) return;
      const category = useCategoryStore.getState().categories.find((c) => c.id === tx.categoryId);
      setSource(tx);
      setName(tx.memo?.trim() || category?.name || '');
      setType(tx.type);
      setAmount(tx.amount);
      setCategoryId(tx.type === 'TRANSFER' ? null : tx.categoryId);
      setAccountId(tx.accountId);
      setToAccountId(tx.type === 'TRANSFER' ? tx.toAccountId : null);
      setBillingDayText(String(Number(tx.date.slice(8, 10))));
      setWeekday(getISODay(parseISO(tx.date)));
      setStartDate(tx.date);
    });
  }, [fromTx, isEdit]);

  const billingDay = isWeekly ? weekday : Number(billingDayText);
  const validDay = isWeekly || (Number.isInteger(billingDay) && billingDay >= 1 && billingDay <= 31);

  const preview = useMemo(() => {
    if (!validDay) return null;
    const schedule = { cycle, billingDay, startDate, endDate: existing?.endDate ?? null };
    // 시작일이 미래면 nextOccurrence가 시작일부터 찾아 준다
    const start = isEdit ? startDate : backdatedStart(startDate, { cycle, billingDay }, today);
    // 새 자동이체를 저장하면 바로 기록될 지난 출금일. 원래 거래의 주기는 그 거래를 연결하므로 뺀다
    const past = isEdit
      ? []
      : dueOccurrences({ ...schedule, startDate: start }, today, source ? [source.date] : []);
    return {
      label: scheduleLabel(schedule),
      next: nextOccurrence(schedule, today),
      past,
    };
  }, [validDay, cycle, billingDay, startDate, today, existing?.endDate, isEdit, source]);

  const onSave = async () => {
    if (!name.trim()) return Alert.alert('이름을 입력해 주세요');
    if (amount <= 0) return Alert.alert('금액을 입력해 주세요');
    if (!accountId) return Alert.alert(`${accountLabel}를 선택해 주세요`);
    if (type === 'TRANSFER') {
      if (!toAccountId) return Alert.alert('입금 계좌를 선택해 주세요');
      if (toAccountId === accountId) return Alert.alert('출금 계좌와 입금 계좌가 같습니다');
    } else if (!categoryId) {
      return Alert.alert('카테고리를 선택해 주세요');
    }
    if (!validDay) return Alert.alert(`${dayLabel}은 1~31 사이로 입력해 주세요`);
    if (!isEdit && !canAddRecurring(isPremium, recurringCount)) {
      return Alert.alert(
        `무료는 자동이체 ${FREE_RECURRING_LIMIT}개까지`,
        '프리미엄에서는 제한 없이 등록할 수 있어요.',
        [
          { text: '닫기', style: 'cancel' },
          { text: '프리미엄 보기', onPress: () => router.push('/premium') },
        ]
      );
    }

    const input: RecurringInput = {
      name: name.trim(),
      type,
      amount,
      accountId,
      toAccountId: type === 'TRANSFER' ? toAccountId : null,
      categoryId: type === 'TRANSFER' ? null : categoryId,
      cycle,
      billingDay,
      startDate: isEdit ? startDate : backdatedStart(startDate, { cycle, billingDay }, today),
      endDate: existing?.endDate ?? null,
      // 지워진 그룹이면 미분류로 저장한다
      groupId: groups.some((g) => g.id === groupId) ? groupId : null,
      excludeFromSpending: type === 'EXPENSE' && excludeFromSpending,
    };
    setSaving(true);
    try {
      if (!isEdit || !id) {
        await add(input, source?.id);
        return router.back();
      }
      await edit(id, input);
      // 이번 주기 거래가 이미 있으면 그것도 바꿀지 묻는다 (지난 주기 거래는 건드리지 않음)
      const updated = useRecurringStore.getState().items.find((r) => r.id === id);
      const txs = updated ? await currentPeriodTransactions(updated) : [];
      if (!updated || txs.length === 0) return router.back();
      Alert.alert(
        '이미 기록된 거래',
        `${CURRENT_PERIOD[cycle]}에 이미 기록된 거래(${txs
          .map((t) => format(parseISO(t.date), 'M/d'))
          .join(', ')})도 바꿀까요?`,
        [
          { text: '앞으로만', style: 'cancel', onPress: () => router.back() },
          {
            text: '같이 수정',
            onPress: () =>
              applyToTransactions(updated, txs)
                .then(() => router.back())
                .catch((e) => Alert.alert('수정 실패', e?.message ?? String(e))),
          },
        ]
      );
    } catch (e: any) {
      Alert.alert('저장 실패', e?.message ?? String(e));
    } finally {
      setSaving(false);
    }
  };

  const onDelete = () => {
    if (!id) return;
    Alert.alert('삭제', '이 자동이체를 삭제할까요?\n이미 기록된 거래는 그대로 남습니다.', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: async () => {
          await remove(id);
          router.back();
        },
      },
    ]);
  };

  if (accounts.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.noticeText}>자동이체를 등록하려면 계좌가 하나 이상 필요합니다.</Text>
        <Pressable onPress={() => router.replace('/account-form')} style={styles.saveBtn}>
          <Text style={styles.saveText}>계좌 추가</Text>
        </Pressable>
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
        keyboardDismissMode="on-drag"
      >
        <Field label="이름">
          <TextInput
            style={inputStyle}
            value={name}
            onChangeText={setName}
            placeholder={isIncome ? '예: 월급' : '예: 넷플릭스, 생활비 이체'}
            placeholderTextColor={Colors.textSecondary}
            autoFocus={!isEdit}
          />
        </Field>

        <Field label="유형">
          <View style={styles.chips}>
            {TYPE_OPTIONS.map((t) => (
              <Chip
                key={t.key}
                label={t.label}
                selected={t.key === type}
                color={t.color}
                onPress={() => changeType(t.key)}
              />
            ))}
          </View>
        </Field>

        <Field label="금액">
          <AmountInput value={amount} onChange={setAmount} />
        </Field>

        {type !== 'TRANSFER' && (
          <Field label="카테고리">
            <View style={styles.chips}>
              {categories.map((c) => (
                <Chip
                  key={c.id}
                  label={`${c.icon ? c.icon + ' ' : ''}${c.name}`}
                  selected={c.id === categoryId}
                  color={isIncome ? Colors.income : Colors.expense}
                  onPress={() => setCategoryId(c.id)}
                />
              ))}
            </View>
          </Field>
        )}

        <Field label={accountLabel}>
          <View style={styles.chips}>
            {accounts.map((a) => (
              <Chip
                key={a.id}
                label={a.name}
                selected={a.id === accountId}
                onPress={() => setAccountId(a.id)}
                tinted={a.type === 'CARD'}
              />
            ))}
          </View>
        </Field>

        {type === 'TRANSFER' && (
          <Field label="입금 계좌">
            <View style={styles.chips}>
              {accounts.map((a) => (
                <Chip
                  key={a.id}
                  label={a.name}
                  selected={a.id === toAccountId}
                  onPress={() => setToAccountId(a.id)}
                  tinted={a.type === 'CARD'}
                />
              ))}
            </View>
          </Field>
        )}

        <Field label="주기">
          <View style={styles.chips}>
            {CYCLE_OPTIONS.map((c) => (
              <Chip
                key={c.key}
                label={c.label}
                selected={c.key === cycle}
                onPress={() => changeCycle(c.key)}
              />
            ))}
          </View>
        </Field>

        <Field label={dayLabel}>
          {isWeekly ? (
            <View style={styles.chips}>
              {WEEKDAY_NAMES.map((name, i) => (
                <Chip
                  key={name}
                  label={name}
                  selected={weekday === i + 1}
                  onPress={() => setWeekday(i + 1)}
                />
              ))}
            </View>
          ) : (
            <View style={styles.dayRow}>
              <TextInput
                style={[inputStyle, styles.dayInput]}
                value={billingDayText}
                onChangeText={(t) => setBillingDayText(t.replace(/[^\d]/g, '').slice(0, 2))}
                keyboardType="number-pad"
                returnKeyType="done"
              />
              <Text style={styles.dayUnit}>일</Text>
              <Text style={styles.dayHint}>31일은 짧은 달에 말일로 처리돼요</Text>
            </View>
          )}
        </Field>

        <Field
          label={
            cycle === 'YEARLY'
              ? `시작일 (이 날짜의 월이 매년 ${isIncome ? '입금' : '출금'} 월)`
              : '시작일'
          }
        >
          <DateStepper value={startDate} onChange={setStartDate} />
        </Field>

        {type === 'EXPENSE' && (
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchLabel}>지출 합계에서 제외</Text>
              <Text style={styles.switchSub}>
                보험료·대출 상환처럼 생활비로 보고 싶지 않은 돈. 기록과 계좌 잔액은 그대로이고, 달력·통계·예산의 지출
                합계에서만 빠집니다. 지난 달 기록에도 바로 적용돼요.
              </Text>
            </View>
            <Switch value={excludeFromSpending} onValueChange={setExcludeFromSpending} />
          </View>
        )}

        <Field label="그룹 (선택)">
          {!isPremium && <PremiumLock compact title="자동이체를 그룹으로 묶기" />}
          <View style={[styles.chips, !isPremium && { display: 'none' }]}>
            {groups.map((g) => (
              <Chip
                key={g.id}
                label={g.name}
                selected={g.id === groupId}
                // 다시 누르면 미분류로
                onPress={() => setGroupId(g.id === groupId ? null : g.id)}
              />
            ))}
            <Pressable onPress={() => router.push('/recurring-groups')} style={styles.groupLink} hitSlop={6}>
              <Text style={styles.groupLinkText}>{groups.length === 0 ? '+ 그룹 만들기' : '그룹 관리'}</Text>
            </Pressable>
          </View>
        </Field>

        {preview && (
          <View style={styles.preview}>
            <Text style={styles.previewText}>
              {preview.label}
              {preview.next
                ? ` · 다음 ${isIncome ? '입금' : '출금'} ${format(parseISO(preview.next), 'yyyy.MM.dd')}`
                : ''}
            </Text>
            <Text style={styles.previewSub}>
              시작일 이후 {dayLabel}이 되면 앱을 열 때 자동으로 기록돼요.
            </Text>
            {startMoved && (
              <Text style={styles.previewSub}>
                주기를 바꿔 시작일을 오늘로 옮겼어요. 지난 날짜도 기록하려면 시작일을 앞당겨 주세요.
              </Text>
            )}
            {source && (
              <Text style={styles.previewSub}>
                {format(parseISO(source.date), 'M월 d일')} 거래는 이 자동이체에 연결돼요.
              </Text>
            )}
            {preview.past.length === 1 && (
              <Text style={styles.previewSub}>
                {format(parseISO(preview.past[0]), 'M월 d일')} 거래도 저장할 때 함께 기록돼요.
              </Text>
            )}
            {preview.past.length > 1 && (
              <Text style={styles.previewSub}>
                {`지난 ${dayLabel} ${preview.past.length}번(${format(parseISO(preview.past[0]), 'M월 d일')} ~ ${format(
                  parseISO(preview.past[preview.past.length - 1]),
                  'M월 d일'
                )})도 저장할 때 기록돼요. 이미 적어 둔 같은 거래가 있으면 새로 만들지 않아요.`}
              </Text>
            )}
          </View>
        )}

      </ScrollView>

      <FormFooter
        saveLabel={isEdit ? '수정' : '저장'}
        onSave={onSave}
        saving={saving}
        onDelete={isEdit ? onDelete : undefined}
        keyboardOpen={keyboard.bottom > 0}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  container: { padding: 20, gap: 20, paddingBottom: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  noticeText: { color: Colors.textSecondary, fontSize: 14, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  switchLabel: { fontSize: 15, fontWeight: '600', color: Colors.textPrimary },
  switchSub: { fontSize: 12, lineHeight: 17, color: Colors.textSecondary, marginTop: 2 },
  groupLink: { paddingHorizontal: 4, paddingVertical: 8 },
  groupLinkText: { fontSize: 14, fontWeight: '600', color: Colors.primary },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dayInput: { width: 64, textAlign: 'center' },
  dayUnit: { fontSize: 15, color: Colors.textPrimary },
  dayHint: { flex: 1, fontSize: 12, color: Colors.textSecondary },
  preview: { padding: 14, borderRadius: 10, backgroundColor: Colors.primaryLight, gap: 4 },
  previewText: { fontSize: 14, fontWeight: '700', color: Colors.primaryDark },
  previewSub: { fontSize: 12, color: Colors.primaryDark },
  saveBtn: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: Colors.primary,
    alignItems: 'center',
  },
  saveText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
