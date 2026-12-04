import { create } from 'zustand';
import { File, Paths } from 'expo-file-system';
import * as iap from '@/services/iap';

type PremiumStore = {
  isPremium: boolean;
  /** 스토어에 표시되는 가격. 아직 못 불러왔으면 null */
  price: string | null;
  /** 결제 시트가 떠 있거나 복원 중 */
  busy: boolean;
  /** 구매 화면에 보여 줄 마지막 실패 안내 */
  error: string | null;
  /** 앱 시작 때: 기기에 적어 둔 값을 먼저 읽고, 스토어에 다시 확인한다 */
  load: () => Promise<void>;
  loadPrice: () => Promise<void>;
  purchase: () => Promise<void>;
  /** 전에 산 것을 다시 확인한다. 찾았으면 true */
  restore: () => Promise<boolean>;
};

/**
 * 구매 여부를 기기에 적어 두는 파일. 오프라인이거나 스토어가 답하지 않아도 프리미엄이 유지되게 한다.
 * DB 에 두지 않는 이유: 백업 파일에 실려 다른 기기로 옮겨지거나 초기화로 지워지면 안 된다
 */
const cacheFile = () => new File(Paths.document, 'premium.json');

function readCache(): boolean {
  try {
    const file = cacheFile();
    return file.exists && JSON.parse(file.textSync()).premium === true;
  } catch {
    return false;
  }
}

function writeCache(premium: boolean) {
  try {
    const file = cacheFile();
    file.create({ overwrite: true });
    file.write(JSON.stringify({ premium }));
  } catch (e) {
    console.error(e);
  }
}

export const usePremiumStore = create<PremiumStore>((set, get) => {
  const grant = (premium: boolean) => {
    if (get().isPremium !== premium) writeCache(premium);
    set({ isPremium: premium });
  };

  return {
    isPremium: false,
    price: null,
    busy: false,
    error: null,
    load: async () => {
      set({ isPremium: readCache() });
      await iap.connect({
        granted: () => {
          grant(true);
          set({ busy: false, error: null });
        },
        failed: (cancelled) =>
          set({ busy: false, error: cancelled ? null : '결제를 완료하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' }),
      });
      // 환불됐으면 여기서 풀린다. 스토어가 답하지 않으면(null) 적어 둔 값을 그대로 둔다
      const owned = await iap.ownsPremium();
      if (owned !== null) grant(owned);
    },
    loadPrice: async () => {
      if (get().price) return;
      set({ price: await iap.premiumPrice() });
    },
    purchase: async () => {
      if (get().busy) return;
      set({ busy: true, error: null });
      const opened = await iap.buyPremium();
      // 승인 대기(가족 공유의 구매 요청)처럼 결과가 바로 오지 않는 경우에도 버튼이 묶이지 않게 푼다
      set({ busy: false, ...(opened ? {} : { error: 'App Store 에 연결할 수 없습니다.' }) });
    },
    restore: async () => {
      if (get().busy) return get().isPremium;
      set({ busy: true, error: null });
      try {
        const owned = await iap.restorePremium();
        if (owned) grant(true);
        return owned;
      } finally {
        set({ busy: false });
      }
    },
  };
});
