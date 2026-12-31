export type Deposit = {
  id: number;
  amount_cents: number;
  note: string;
  author_id: number;
  created_at: string;
};

export type DepositReceipt = { id: number; amount_cents: number };

export type PageParams = { limit?: number; offset?: number };
