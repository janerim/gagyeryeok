import { PREMIUM_PRODUCT_ID } from '@/domain/premium';

/**
 * App Store 결제(StoreKit)를 감싼다. 결제는 Apple 이 처리하고 앱은 "샀는지"만 기기에서 확인한다.
 * 서버도, 결제 대행 서비스도 쓰지 않는다 (개인정보 처리방침: 제3자와 통신하지 않음).
 *
 * 네이티브 모듈이 없는 환경(웹, Expo Go)에서는 모든 호출이 "쓸 수 없음"으로 끝난다.
 */
type Iap = typeof import('expo-iap');

let lib: Iap | null | undefined;
function load(): Iap | null {
  if (lib === undefined) {
    try {
      lib = require('expo-iap') as Iap;
    } catch {
      lib = null;
    }
  }
  return lib;
}

let connecting: Promise<boolean> | null = null;
let onGranted: (() => void) | null = null;
let onFailed: ((cancelled: boolean) => void) | null = null;

/** 스토어에 연결하고 구매 결과를 듣기 시작한다. 여러 번 불러도 한 번만 연결한다 */
export function connect(handlers: {
  /** 프리미엄 구매가 확인됐을 때 (방금 산 것, 승인 대기 후 뒤늦게 온 것 모두) */
  granted: () => void;
  /** 구매 실패. 사용자가 취소한 것이면 cancelled */
  failed: (cancelled: boolean) => void;
}): Promise<boolean> {
  onGranted = handlers.granted;
  onFailed = handlers.failed;
  if (!connecting) {
    connecting = (async () => {
      const iap = load();
      if (!iap) return false;
      await iap.initConnection();
      iap.purchaseUpdatedListener((purchase) => {
        if (purchase.productId !== PREMIUM_PRODUCT_ID) return;
        // 끝냈다고 알려 주지 않으면 앱을 켤 때마다 같은 거래가 다시 온다
        iap
          .finishTransaction({ purchase, isConsumable: false })
          .catch(console.error)
          .finally(() => onGranted?.());
      });
      iap.purchaseErrorListener((error) => {
        onFailed?.(iap.isUserCancelledError(error));
      });
      return true;
    })().catch((e) => {
      console.error(e);
      connecting = null; // 다음에 다시 시도할 수 있게
      return false;
    });
  }
  return connecting;
}

const connected = () => connecting ?? Promise.resolve(false);

/** 프리미엄을 갖고 있는지. 스토어에 물어볼 수 없으면 null (그때는 기기에 적어 둔 값을 믿는다) */
export async function ownsPremium(): Promise<boolean | null> {
  const iap = load();
  if (!iap || !(await connected())) return null;
  try {
    const purchases = await iap.getAvailablePurchases();
    return purchases.some((p) => p.productId === PREMIUM_PRODUCT_ID);
  } catch (e) {
    console.error(e);
    return null;
  }
}

/** 스토어에 표시되는 가격 (예: "₩3,900"). 상품을 불러오지 못하면 null */
export async function premiumPrice(): Promise<string | null> {
  const iap = load();
  if (!iap || !(await connected())) return null;
  try {
    const products = await iap.fetchProducts({ skus: [PREMIUM_PRODUCT_ID], type: 'in-app' });
    const product = (products ?? []).find((p) => p.id === PREMIUM_PRODUCT_ID);
    return product?.displayPrice ?? null;
  } catch (e) {
    console.error(e);
    return null;
  }
}

/**
 * 결제 시트를 연다. 결과는 connect 에 넘긴 granted / failed 로 온다.
 * 스토어에 연결하지 못했으면 false
 */
export async function buyPremium(): Promise<boolean> {
  const iap = load();
  if (!iap || !(await connected())) return false;
  try {
    await iap.requestPurchase({ request: { apple: { sku: PREMIUM_PRODUCT_ID } }, type: 'in-app' });
  } catch (e) {
    // 같은 실패가 purchaseErrorListener 로도 오지만, 안 오는 경우에 대비해 여기서도 알린다
    onFailed?.(iap.isUserCancelledError(e));
  }
  return true;
}

/** 같은 Apple 계정으로 전에 산 것을 다시 확인한다. 샀으면 true */
export async function restorePremium(): Promise<boolean> {
  const iap = load();
  if (!iap || !(await connected())) throw new Error('App Store 에 연결할 수 없습니다.');
  await iap.restorePurchases();
  return (await ownsPremium()) === true;
}

/**
 * TestFlight·개발 빌드인지. App Store 에서 받은 앱이면 false.
 * 확인하지 못하면 false (정식 버전에서 테스트용 잠금 해제가 열리는 일이 없게)
 */
export async function isTestBuild(): Promise<boolean> {
  if (__DEV__) return true;
  const iap = load();
  if (!iap || !(await connected())) return false;
  try {
    // TestFlight 로 받은 앱은 Sandbox, App Store 에서 받은 앱은 Production
    const app = await iap.getAppTransactionIOS();
    return !!app && app.environment !== 'Production';
  } catch (e) {
    console.error(e);
    return false;
  }
}
