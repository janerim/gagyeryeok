import { useEffect } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '@/constants/colors';
import { PREMIUM_FEATURES } from '@/domain/premium';
import { usePremiumStore } from '@/store/premiumStore';

/** 프리미엄 구매 화면: 무엇이 열리는지, 가격, 구매·구매 복원 */
export default function PremiumScreen() {
  const { owned, testBuild, testUnlock, setTestUnlock, price, busy, error, loadPrice, purchase, restore } =
    usePremiumStore();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    loadPrice().catch(console.error);
  }, [loadPrice]);

  const onRestore = async () => {
    try {
      const found = await restore();
      if (!found) Alert.alert('구매 내역이 없습니다', '이 Apple 계정으로 구매한 프리미엄을 찾지 못했습니다.');
    } catch (e: any) {
      Alert.alert('복원 실패', e?.message ?? String(e));
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>가계력 프리미엄</Text>
        <Text style={styles.lead}>
          기록은 계속 무료입니다.{'\n'}프리미엄은 쓴 돈을 돌아보는 기능을 엽니다.
        </Text>

        <View style={styles.features}>
          {PREMIUM_FEATURES.map((f) => (
            <View key={f.title} style={styles.feature}>
              <Ionicons name="checkmark-circle" size={20} color={Colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.featureTitle}>{f.title}</Text>
                <Text style={styles.featureDesc}>{f.desc}</Text>
              </View>
            </View>
          ))}
        </View>

        {testBuild && (
          <View style={styles.test}>
            <View style={{ flex: 1 }}>
              <Text style={styles.testTitle}>테스트 빌드: 프리미엄 열어 두기</Text>
              <Text style={styles.testDesc}>
                TestFlight 에서만 보이는 스위치입니다. 끄면 무료 사용자의 잠긴 화면을 볼 수 있어요. App Store
                버전에는 나오지 않습니다.
              </Text>
            </View>
            <Switch value={testUnlock} onValueChange={setTestUnlock} />
          </View>
        )}

        <Text style={styles.note}>
          한 번 결제하면 계속 쓸 수 있습니다. 구독이 아닙니다.{'\n'}
          결제는 Apple 이 처리하며, 같은 Apple 계정의 다른 기기에서는 구매 복원으로 다시 열 수 있습니다.
        </Text>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        {error && <Text style={styles.error}>{error}</Text>}
        {owned ? (
          <>
            <View style={styles.owned}>
              <Ionicons name="checkmark-circle" size={20} color={Colors.primary} />
              <Text style={styles.ownedText}>프리미엄을 사용 중입니다</Text>
            </View>
            <Pressable onPress={() => router.back()} style={styles.restoreBtn} hitSlop={6}>
              <Text style={styles.restoreText}>닫기</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Pressable
              onPress={() => purchase().catch(console.error)}
              disabled={busy || !price}
              style={({ pressed }) => [styles.buyBtn, (busy || !price) && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}
            >
              {busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buyText}>{price ? `${price} · 한 번 결제로 열기` : '상품 정보를 불러오는 중'}</Text>
              )}
            </Pressable>
            <Pressable onPress={onRestore} disabled={busy} style={styles.restoreBtn} hitSlop={6}>
              <Text style={styles.restoreText}>구매 복원</Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  container: { padding: 24, gap: 20 },
  title: { fontSize: 24, fontWeight: '800', color: Colors.textPrimary },
  lead: { fontSize: 15, lineHeight: 22, color: Colors.textSecondary },
  features: { gap: 16, padding: 16, borderRadius: 12, backgroundColor: Colors.surface },
  feature: { flexDirection: 'row', gap: 10 },
  featureTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  featureDesc: { marginTop: 2, fontSize: 13, lineHeight: 18, color: Colors.textSecondary },
  test: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  testTitle: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  testDesc: { marginTop: 2, fontSize: 12, lineHeight: 17, color: Colors.textSecondary },
  note: { fontSize: 12, lineHeight: 18, color: Colors.textSecondary },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
  },
  error: { fontSize: 13, color: Colors.danger, textAlign: 'center' },
  buyBtn: {
    minHeight: 50,
    borderRadius: 10,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buyText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  restoreBtn: { paddingVertical: 10, alignItems: 'center' },
  restoreText: { fontSize: 14, fontWeight: '600', color: Colors.textSecondary },
  owned: {
    minHeight: 50,
    flexDirection: 'row',
    gap: 8,
    borderRadius: 10,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ownedText: { fontSize: 16, fontWeight: '700', color: Colors.primaryDark },
});
