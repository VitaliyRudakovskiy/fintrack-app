export type PageParams = {
  limit?: number;
  offset?: number;
};

export type TransactionFilters = PageParams & {
  from?: string;
  to?: string;
  type?: 'income' | 'expense';
  category_id?: number;
  author_id?: number;
};

export const queryKeys = {
  me: ['me'],
  profiles: ['profiles'],
  categories: ['categories'],
  transactions: {
    all: ['transactions'],
    list: (filters: TransactionFilters) => ['transactions', 'list', filters] as const,
  },
  summary: {
    all: ['summary'],
    range: (from: string, to: string) => ['summary', from, to] as const,
  },
  savings: ['savings'],
  savingsDeposits: {
    all: ['savingsDeposits'],
    list: (page: PageParams) => ['savingsDeposits', page] as const,
  },
  goals: {
    all: ['goals'],
    list: ['goals', 'list'],
    detail: (id: number) => ['goals', 'detail', id] as const,
  },
  goalDeposits: {
    all: ['goalDeposits'],
    byGoal: (id: number, page: PageParams) => ['goalDeposits', id, page] as const,
  },
} as const;
