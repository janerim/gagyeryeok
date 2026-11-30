import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Keyboard,
  type KeyboardEvent,
  TextInput,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
} from 'react-native';

const MARGIN = 12;

/**
 * 폼 화면에서 키보드가 하단 버튼과 입력칸을 가리지 않게 한다.
 * - bottom: 키보드 높이. 화면 루트의 paddingBottom 으로 주면 스크롤 영역과 하단 줄이 키보드 위로 올라온다
 *   (폼은 모두 화면 맨 아래까지 닿는 모달이라 키보드 높이를 그대로 쓴다).
 *   0 보다 크면 키보드가 떠 있는 것이라, FormFooter 가 저장 버튼 대신 '완료' 줄을 보여준다
 * - scrollRef, onScroll: 폼의 ScrollView 에 연결한다. 포커스된 입력이 가려졌을 때 보이는 데까지 올리는 데 쓴다
 */
export function useKeyboardInset() {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [bottom, setBottom] = useState(0);
  const offsetY = useRef(0);
  const current = useRef(0);

  useEffect(() => {
    // 높이가 실제로 바뀔 때만 애니메이션을 건다. 같은 키보드끼리 입력칸을 옮기면(금액 → 출금일) 높이가 같아
    // 화면이 다시 그려지지 않는데, 그때 걸어 둔 애니메이션이 남아 다음에 글자를 칠 때의 화면 갱신에 적용된다
    const move = (e: KeyboardEvent, height: number) => {
      if (height === current.current) return;
      current.current = height;
      Keyboard.scheduleLayoutAnimation(e);
      setBottom(height);
    };
    const subs = [
      Keyboard.addListener('keyboardWillShow', (e) => move(e, e.endCoordinates.height)),
      Keyboard.addListener('keyboardWillHide', (e) => move(e, 0)),
      // 화면이 줄어든 뒤, 포커스된 입력이 스크롤 영역 아래로 밀려나 있으면 보이는 데까지 올린다
      Keyboard.addListener('keyboardDidShow', () => {
        const input = TextInput.State.currentlyFocusedInput();
        const scroll = scrollRef.current;
        if (!input || !scroll) return;
        scroll.measureInWindow((_sx, sy, _sw, sh) => {
          input.measureInWindow((_x, y, _w, h) => {
            const over = y + h + MARGIN - (sy + sh);
            if (over > 0) scroll.scrollTo({ y: offsetY.current + over });
          });
        });
      }),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offsetY.current = e.nativeEvent.contentOffset.y;
  };

  return { scrollRef, bottom, onScroll };
}
