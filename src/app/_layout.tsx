import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Colors } from '@/constants/colors';
import { getDB } from '@/data/db/database';
import { useAccountStore } from '@/store/accountStore';
import { useBudgetStore } from '@/store/budgetStore';
import { useCategoryStore } from '@/store/categoryStore';
import { useRecurringGroupStore } from '@/store/recurringGroupStore';
import { usePremiumStore } from '@/store/premiumStore';
import { useRecurringStore } from '@/store/recurringStore';

export default function RootLayout() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      await getDB(); // 마이그레이션 먼저
      await Promise.all([
        useAccountStore.getState().load(),
        useBudgetStore.getState().load(),
        useCategoryStore.getState().load(),
        useRecurringStore.getState().load(),
        useRecurringGroupStore.getState().load(),
      ]);
      await useRecurringStore.getState().generateDue();
      setReady(true);
      // 스토어 확인은 화면을 막지 않는다. 적어 둔 구매 여부는 이 안에서 바로 읽힌다
      usePremiumStore.getState().load().catch(console.error);
    })().catch(console.error);
  }, []);

  // 앱을 켜 둔 채 날짜가 바뀔 수 있으므로, 다시 앞으로 올 때마다 자동이체를 확인한다
  useEffect(() => {
    if (!ready) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') useRecurringStore.getState().generateDue().catch(console.error);
    });
    return () => sub.remove();
  }, [ready]);

  if (!ready) return <View style={{ flex: 1, backgroundColor: Colors.background }} />;

  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShown: false,
            headerTintColor: Colors.primary,
            headerTitleStyle: { fontSize: 17, fontWeight: '600' },
            headerStyle: { backgroundColor: Colors.background },
            headerShadowVisible: false,
            headerBackTitle: '뒤로',
            contentStyle: { backgroundColor: Colors.background },
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="transaction-form"
            options={{ presentation: 'modal', headerShown: true, title: '거래' }}
          />
          <Stack.Screen
            name="account-form"
            options={{ presentation: 'modal', headerShown: true, title: '계좌' }}
          />
          <Stack.Screen
            name="category-form"
            options={{ presentation: 'modal', headerShown: true, title: '카테고리' }}
          />
          <Stack.Screen
            name="recurring-form"
            options={{ presentation: 'modal', headerShown: true, title: '자동이체' }}
          />
          <Stack.Screen name="recurring" options={{ headerShown: true, title: '자동이체' }} />
          <Stack.Screen
            name="premium"
            options={{ presentation: 'modal', headerShown: true, title: '프리미엄' }}
          />
          <Stack.Screen name="budget" options={{ headerShown: true, title: '예산' }} />
          <Stack.Screen name="retro" options={{ headerShown: true, title: '회고' }} />
          <Stack.Screen
            name="recurring-groups"
            options={{ headerShown: true, title: '자동이체 그룹' }}
          />
          <Stack.Screen
            name="settings/index"
            options={{ headerShown: true, title: '설정' }}
          />
          <Stack.Screen
            name="settings/categories"
            options={{ headerShown: true, title: '카테고리 관리' }}
          />
          <Stack.Screen
            name="settings/accounts"
            options={{ headerShown: true, title: '계좌 관리' }}
          />
          <Stack.Screen
            name="settings/reset"
            options={{ headerShown: true, title: '데이터 초기화' }}
          />
          <Stack.Screen
            name="settings/backup"
            options={{ headerShown: true, title: '백업 · 복원' }}
          />
        </Stack>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}
