import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import ReorderableList, {
  reorderItems,
  useReorderableDrag,
  type ReorderableListReorderEvent,
} from 'react-native-reorderable-list';
import { Colors } from '@/constants/colors';
import { inputStyle } from '@/components/common/Field';
import { useKeyboardInset } from '@/hooks/useKeyboardInset';
import { usePremiumStore } from '@/store/premiumStore';
import { useRecurringGroupStore } from '@/store/recurringGroupStore';
import { useRecurringStore } from '@/store/recurringStore';
import type { RecurringGroup } from '@/types';

/** 자동이체 그룹 관리: 아래 입력칸으로 추가, 이름을 눌러 고치고, 편집에서 순서 변경·삭제 */
export default function RecurringGroupsScreen() {
  const { groups, add, rename, remove, reorder } = useRecurringGroupStore();
  const recurrings = useRecurringStore((s) => s.items);
  const [editing, setEditing] = useState(false);
  const isPremium = usePremiumStore((s) => s.isPremium);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const keyboard = useKeyboardInset();
  // 드래그 직후 저장이 끝나기 전까지 화면이 되돌아가지 않도록 순서를 로컬에 둔다
  const [list, setList] = useState(groups);
  useEffect(() => setList(groups), [groups]);

  const taken = (name: string, exceptId?: string) =>
    groups.some((g) => g.id !== exceptId && g.name === name);

  const onAdd = async () => {
    const name = newName.trim();
    if (!name) return;
    if (!isPremium) return router.push('/premium');
    if (taken(name)) return Alert.alert('같은 이름의 그룹이 있습니다');
    try {
      await add(name);
      setNewName('');
    } catch (e: any) {
      Alert.alert('추가 실패', e?.message ?? String(e));
    }
  };

  const onRename = async (g: RecurringGroup, text: string) => {
    setRenamingId(null);
    const name = text.trim();
    if (!name || name === g.name) return;
    if (taken(name, g.id)) return Alert.alert('같은 이름의 그룹이 있습니다');
    await rename(g.id, name).catch((e) => Alert.alert('수정 실패', e?.message ?? String(e)));
  };

  const onDelete = (g: RecurringGroup) => {
    const count = recurrings.filter((r) => r.groupId === g.id).length;
    Alert.alert(
      '그룹 삭제',
      count > 0
        ? `'${g.name}' 그룹을 삭제할까요?\n안에 있는 자동이체 ${count}개는 미분류로 옮겨지고 지워지지 않습니다.`
        : `'${g.name}' 그룹을 삭제할까요?`,
      [
        { text: '취소', style: 'cancel' },
        {
          text: '삭제',
          style: 'destructive',
          onPress: () => remove(g.id).catch((e) => Alert.alert('삭제 실패', e?.message ?? String(e))),
        },
      ]
    );
  };

  const onReorder = ({ from, to }: ReorderableListReorderEvent) => {
    const next = reorderItems(list, from, to);
    setList(next);
    reorder(next.map((g) => g.id)).catch(console.error);
  };

  return (
    <View style={[styles.screen, { paddingBottom: keyboard.bottom }]}>
      <Stack.Screen
        options={{
          headerRight: () =>
            groups.length > 0 ? (
              <Pressable onPress={() => setEditing((e) => !e)} hitSlop={8}>
                <Text style={styles.headerBtn}>{editing ? '완료' : '편집'}</Text>
              </Pressable>
            ) : null,
        }}
      />
      <ReorderableList
        data={list}
        keyExtractor={(g) => g.id}
        onReorder={onReorder}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <GroupRow
            group={item}
            count={recurrings.filter((r) => r.groupId === item.id).length}
            editing={editing}
            renaming={renamingId === item.id}
            onPress={() => setRenamingId(item.id)}
            onRename={(text) => onRename(item, text)}
            onDelete={() => onDelete(item)}
          />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>그룹이 없습니다.</Text>
            <Text style={styles.emptySub}>
              고정비, 구독, 저축처럼 자동이체를{'\n'}묶어 볼 이름을 만들어 보세요.
            </Text>
          </View>
        }
      />
      <View style={styles.addRow}>
        <TextInput
          style={[inputStyle, styles.addInput]}
          value={newName}
          onChangeText={setNewName}
          placeholder="새 그룹 이름"
          placeholderTextColor={Colors.textSecondary}
          returnKeyType="done"
          onSubmitEditing={onAdd}
          maxLength={20}
        />
        <Pressable
          onPress={onAdd}
          disabled={!newName.trim()}
          style={[styles.addBtn, !newName.trim() && { opacity: 0.4 }]}
        >
          <Text style={styles.addText}>추가</Text>
        </Pressable>
      </View>
    </View>
  );
}

function GroupRow({
  group,
  count,
  editing,
  renaming,
  onPress,
  onRename,
  onDelete,
}: {
  group: RecurringGroup;
  count: number;
  editing: boolean;
  renaming: boolean;
  onPress: () => void;
  onRename: (text: string) => void;
  onDelete: () => void;
}) {
  const drag = useReorderableDrag();
  const [text, setText] = useState(group.name);
  useEffect(() => setText(group.name), [group.name, renaming]);

  return (
    <View style={styles.row}>
      {editing && (
        <Pressable
          onPress={onDelete}
          hitSlop={8}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel={`${group.name} 삭제`}
        >
          <Ionicons name="remove-circle" size={22} color={Colors.danger} />
        </Pressable>
      )}
      {renaming && !editing ? (
        <TextInput
          style={[inputStyle, styles.renameInput]}
          value={text}
          onChangeText={setText}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={() => onRename(text)}
          onBlur={() => onRename(text)}
          maxLength={20}
        />
      ) : (
        <Pressable onPress={onPress} disabled={editing} style={styles.nameBtn}>
          <Text style={styles.name} numberOfLines={1}>
            {group.name}
          </Text>
          <Text style={styles.count}>{count}개</Text>
        </Pressable>
      )}
      {editing && (
        <Pressable
          onPressIn={drag}
          hitSlop={10}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel="순서 변경"
        >
          <Text style={styles.handleText}>≡</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  headerBtn: { fontSize: 16, fontWeight: '600', color: Colors.primary },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 52,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.background,
  },
  nameBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14 },
  name: { flexShrink: 1, fontSize: 16, color: Colors.textPrimary },
  count: { fontSize: 13, color: Colors.textSecondary },
  renameInput: { flex: 1, marginVertical: 6 },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  handleText: { fontSize: 22, color: Colors.textSecondary },
  empty: { alignItems: 'center', paddingTop: 60, gap: 8 },
  emptyText: { color: Colors.textSecondary, fontSize: 14, fontWeight: '600' },
  emptySub: { color: Colors.textSecondary, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  addRow: {
    flexDirection: 'row',
    gap: 8,
    padding: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
  },
  addInput: { flex: 1 },
  addBtn: {
    paddingHorizontal: 18,
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: Colors.primary,
  },
  addText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
