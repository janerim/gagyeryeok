import type { AccountRepository } from './AccountRepository';
import type { BackupRepository } from './BackupRepository';
import type { BudgetRepository } from './BudgetRepository';
import type { CategoryRepository } from './CategoryRepository';
import type { RecurringGroupRepository } from './RecurringGroupRepository';
import type { RecurringRepository } from './RecurringRepository';
import type { ResetRepository } from './ResetRepository';
import type { RetrospectiveRepository } from './RetrospectiveRepository';
import type { TransactionRepository } from './TransactionRepository';
import { SqliteAccountRepository } from './SqliteAccountRepository';
import { SqliteBackupRepository } from './SqliteBackupRepository';
import { SqliteBudgetRepository } from './SqliteBudgetRepository';
import { SqliteCategoryRepository } from './SqliteCategoryRepository';
import { SqliteRecurringGroupRepository } from './SqliteRecurringGroupRepository';
import { SqliteRecurringRepository } from './SqliteRecurringRepository';
import { SqliteResetRepository } from './SqliteResetRepository';
import { SqliteRetrospectiveRepository } from './SqliteRetrospectiveRepository';
import { SqliteTransactionRepository } from './SqliteTransactionRepository';

/**
 * 화면·스토어는 이 객체를 통해서만 데이터에 접근한다.
 * 3차(서버 동기화)에서는 여기의 구현체만 교체한다.
 */
export const repositories: {
  account: AccountRepository;
  backup: BackupRepository;
  budget: BudgetRepository;
  category: CategoryRepository;
  recurring: RecurringRepository;
  recurringGroup: RecurringGroupRepository;
  reset: ResetRepository;
  retrospective: RetrospectiveRepository;
  transaction: TransactionRepository;
} = {
  account: new SqliteAccountRepository(),
  backup: new SqliteBackupRepository(),
  budget: new SqliteBudgetRepository(),
  category: new SqliteCategoryRepository(),
  recurring: new SqliteRecurringRepository(),
  recurringGroup: new SqliteRecurringGroupRepository(),
  reset: new SqliteResetRepository(),
  retrospective: new SqliteRetrospectiveRepository(),
  transaction: new SqliteTransactionRepository(),
};

export type { AccountRepository, BackupRepository, CategoryRepository, RecurringRepository, TransactionRepository };
