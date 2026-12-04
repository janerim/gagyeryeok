import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/constants/colors';

type Props = {
  title: string;
  desc?: string;
  /** 한 줄짜리 작은 모양 (폼 안에서) */
  compact?: boolean;
};

/** 프리미엄 기능 자리에 두는 안내. 누르면 구매 화면으로 간다 */
export function PremiumLock({ title, desc, compact = false }: Props) {
  return (
    <Pressable
      onPress={() => router.push('/premium')}
      style={({ pressed }) => [compact ? styles.compact : styles.card, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
      accessibilityLabel={`${title}. 프리미엄 알아보기`}
    >
      <Ionicons name="lock-closed" size={compact ? 14 : 18} color={Colors.primaryDark} />
      <View style={{ flex: 1 }}>
        <Text style={compact ? styles.compactTitle : styles.title}>{title}</Text>
        {desc && !compact && <Text style={styles.desc}>{desc}</Text>}
      </View>
      <Text style={styles.more}>프리미엄 ›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 12,
    backgroundColor: Colors.primaryLight,
  },
  compact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: Colors.primaryLight,
  },
  title: { fontSize: 15, fontWeight: '700', color: Colors.primaryDark },
  compactTitle: { fontSize: 14, fontWeight: '600', color: Colors.primaryDark },
  desc: { marginTop: 3, fontSize: 13, lineHeight: 18, color: Colors.primaryDark },
  more: { fontSize: 13, fontWeight: '700', color: Colors.primary },
});
