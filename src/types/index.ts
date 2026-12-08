export type AccountType = 'CHECKING' | 'SAVINGS' | 'CARD' | 'CASH' | 'OTHER';
export type CategoryType = 'EXPENSE' | 'INCOME';
export type TransactionType = 'INCOME' | 'EXPENSE' | 'TRANSFER';

type Audit = {
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};

export type Account = Audit & {
  id: string;
  name: string;
  type: AccountType;
  purpose: string | null;
  initialBalance: number;
  sortOrder: number;
  isHidden: boolean;
  showOnHome: boolean; // 캘린더 위에 이 계좌의 쓸 수 있는 돈을 보여준다 (한 계좌만)
};

export type AccountInput = {
  name: string;
  type: AccountType;
  purpose: string | null;
  initialBalance: number;
};

export type Category = Audit & {
  id: string;
  name: string;
  type: CategoryType;
  icon: string | null;
  sortOrder: number;
};

export type CategoryInput = {
  name: string;
  type: CategoryType;
  icon: string | null;
};

/** 지출을 돌아보는 표시: 꼭 필요했던 구매 / 충동 구매. 표시하지 않았으면 null */
export type Necessity = 'NEEDED' | 'IMPULSE';

export type Transaction = Audit & {
  id: string;
  type: TransactionType;
  amount: number;
  date: string; // YYYY-MM-DD
  accountId: string; // INCOME: 입금 계좌 / EXPENSE, TRANSFER: 출금 계좌
  toAccountId: string | null; // TRANSFER 입금 계좌
  categoryId: string | null; // TRANSFER는 null
  memo: string | null;
  recurringId: string | null;
  necessity: Necessity | null; // 지출만
  review: string | null; // 지출만. 구매를 돌아본 한 줄
  /** 지출 합계(달력·통계·예산·회고)에서 뺀다. 자동이체의 설정을 따라간다. 잔액에는 그대로 반영 */
  excludeFromSpending: boolean;
};

export type TransactionInput = {
  type: TransactionType;
  amount: number;
  date: string;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  memo: string | null;
  /** 생략하면 수정할 때 기존 값을 그대로 둔다 (자동이체가 거래를 고칠 때 리뷰를 지우지 않도록) */
  necessity?: Necessity | null;
  review?: string | null;
  /** 생략하면 새 거래는 false, 수정은 기존 값을 그대로 둔다 */
  excludeFromSpending?: boolean;
};

/** 회고 주기. 주간은 월요일~일요일 */
export type RetroPeriodType = 'WEEK' | 'MONTH';

/** 한 주·한 달을 돌아보며 남긴 메모. 주기마다 하나 */
export type Retrospective = {
  periodType: RetroPeriodType;
  periodKey: string; // WEEK: 그 주 월요일(YYYY-MM-DD) / MONTH: YYYY-MM
  note: string;
  updatedAt: string;
};

/** 매달 같은 금액으로 적용되는 예산. categoryId 가 null 이면 한 달 전체 지출 예산 */
export type Budget = {
  categoryId: string | null;
  amount: number;
};

export type RecurringType = 'EXPENSE' | 'INCOME' | 'TRANSFER';
export type RecurringCycle = 'WEEKLY' | 'MONTHLY' | 'YEARLY';

/** 자동이체(정기 거래). YEARLY는 start_date의 월을 매년 출금 월로 쓴다 */
export type Recurring = Audit & {
  id: string;
  name: string;
  type: RecurringType;
  amount: number;
  accountId: string; // INCOME: 입금 계좌 / EXPENSE, TRANSFER: 출금 계좌
  toAccountId: string | null; // TRANSFER 입금 계좌
  categoryId: string | null; // TRANSFER는 null
  cycle: RecurringCycle;
  billingDay: number; // WEEKLY: 요일 1(월)~7(일) / 그 외: 1~31, 없는 날짜는 그 달 말일로 보정
  startDate: string; // YYYY-MM-DD
  endDate: string | null;
  groupId: string | null; // 자동이체 목록에서 묶는 그룹. 없으면 미분류
  /** 지출형만: 이 자동이체로 나간 돈을 지출 합계에서 뺀다 (보험료처럼 생활비로 보고 싶지 않은 돈) */
  excludeFromSpending: boolean;
  sortOrder: number; // 목록 전체에서의 순서
};

export type RecurringInput = Omit<
  Recurring,
  'id' | 'sortOrder' | 'createdAt' | 'updatedAt' | 'deletedAt'
>;

/** 자동이체 목록을 묶는 그룹 (고정비, 구독, 저축 등). 사용자가 직접 만든다 */
export type RecurringGroup = Audit & {
  id: string;
  name: string;
  sortOrder: number;
};
