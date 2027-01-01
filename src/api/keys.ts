import type { PageParams } from './deposits';
import type { TransactionFilters } from './transactions';

export const queryKeys = {
  me: ['me'],
  profiles: ['profiles'],
  categories: ['categories'],
  transactions: {
    all: ['transactions'],
    list: (filters: TransactionFilters) => ['transactions', 'list', filters] as const,
    /** Отдельно от list: у бесконечного запроса другой вид данных. */
    pages: (filters: TransactionFilters) => ['transactions', 'pages', filters] as const,
  },
  summary: {
    all: ['summary'],
    range: (from: string, to: string) => ['summary', from, to] as const,
  },
  savings: ['savings'],
  savingsDeposits: {
    all: ['savingsDeposits'],
    list: (page: PageParams) => ['savingsDeposits', page] as const,
    pages: ['savingsDeposits', 'pages'],
  },
  goals: {
    all: ['goals'],
    list: ['goals', 'list'],
    detail: (id: number) => ['goals', 'detail', id] as const,
  },
  goalDeposits: {
    all: ['goalDeposits'],
    byGoal: (id: number, page: PageParams) => ['goalDeposits', id, page] as const,
    pages: (id: number) => ['goalDeposits', id, 'pages'] as const,
  },
} as const;
