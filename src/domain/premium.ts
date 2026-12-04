import type { RetroPeriodType } from '@/types';

/** App Store Connect 에 등록하는 비소모성 인앱 상품 ID */
export const PREMIUM_PRODUCT_ID = 'com.ryubi.gagyeryeok.premium';

/** 무료로 등록할 수 있는 자동이체 수 */
export const FREE_RECURRING_LIMIT = 5;

/**
 * 자동이체를 새로 등록할 수 있는지. 이미 등록된 것은 한도를 넘어도 그대로 쓴다
 * (백업 복원이나 환불 뒤에도 기존 자동이체가 멈추지 않게)
 */
export function canAddRecurring(premium: boolean, count: number): boolean {
  return premium || count < FREE_RECURRING_LIMIT;
}

/** 회고를 볼 수 있는지. 무료는 이번 주 주간 회고만 */
export function canViewRetro(premium: boolean, type: RetroPeriodType, isCurrent: boolean): boolean {
  return premium || (type === 'WEEK' && isCurrent);
}

/** 구매 화면에 보여 주는 프리미엄 기능 */
export const PREMIUM_FEATURES: { title: string; desc: string }[] = [
  { title: '예산', desc: '한 달·카테고리별 예산을 세우고 남은 돈과 하루에 쓸 수 있는 돈 보기' },
  { title: '회고 전체', desc: '지난 주·월간 회고, 충동 구매 패턴, 남긴 리뷰 모아 보기, 회고 메모' },
  { title: '한 줄 리뷰', desc: '지출마다 왜 샀는지, 잘 샀는지 한 줄로 남기기' },
  { title: '자동이체 무제한', desc: `무료는 ${FREE_RECURRING_LIMIT}개까지. 구독이 많아도 전부 등록` },
  { title: '자동이체 그룹', desc: '구독·공과금·저축처럼 묶어서 그룹별 합계 보기' },
];
