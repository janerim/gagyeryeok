export type ResetCounts = {
  transactions: number; // 삭제되지 않은 거래
  retrospectives: number; // 회고 메모
  recurrings: number; // 삭제되지 않은 자동이체
  recurringGroups: number;
  /** 기본 카테고리로 되돌리면 지워질 카테고리 (직접 만든 것) */
  customCategories: number;
  accounts: number; // 삭제되지 않은 계좌 (숨김 포함)
};

export interface ResetRepository {
  counts(): Promise<ResetCounts>;
  /**
   * 거래와 회고 메모를 모두 지운다. 계좌의 초기 잔액은 그대로다.
   * 남아 있는 자동이체가 기록한 거래는 삭제 표시만 해서, 지난 출금일 거래가 다시 만들어지지 않게 한다
   */
  resetTransactions(): Promise<void>;
  /** 자동이체와 그룹을 모두 지운다. 이미 기록된 거래는 남고 자동이체 표시만 떨어진다 */
  resetRecurrings(): Promise<void>;
  /** 카테고리를 기본값으로 되돌린다. 지운 카테고리로 적은 거래는 그 이름으로 계속 보인다 */
  resetCategories(): Promise<void>;
  /** 위 셋을 한 번에. 계좌는 남긴다 */
  resetAll(): Promise<void>;
  /** 계좌까지 모두 지워 앱을 처음 설치한 상태로 만든다 */
  resetFactory(): Promise<void>;
}
