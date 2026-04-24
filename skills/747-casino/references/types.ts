// Casino agents configuration
export const CASINO_AGENTS = ["marcthepogi", "teammarc", "bossmarc747"] as const;
export type CasinoAgent = typeof CASINO_AGENTS[number];

// Account types
export type AccountType = "player" | "agent";

// Transaction statuses
export const TX_STATUSES = [
  "pending",      // Payment initiated, waiting for NexusPay
  "paid",         // NexusPay confirmed payment
  "processing",   // Crediting chips to casino
  "completed",    // Chips credited successfully
  "failed",       // Transaction failed
  "refunded"      // Payment refunded
] as const;
export type TxStatus = typeof TX_STATUSES[number];

// Transaction record
export interface Transaction {
  id: string;
  casinoUsername: string;
  accountType: AccountType;
  agent: CasinoAgent;
  clientId: string;
  amount: number;
  status: TxStatus;
  nexusPayOrderNo?: string;
  nexusPayTxId?: string;
  casinoTxNonce?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

// API responses
export interface VerifyUserResponse {
  success: boolean;
  message?: string;
  agent?: CasinoAgent;
  clientId?: string;
  accountType?: AccountType;
  username?: string;
}

export interface CreatePaymentResponse {
  success: boolean;
  message?: string;
  transactionId?: string;
  checkoutUrl?: string;
  expiresAt?: number;
}

export interface TransactionStatusResponse {
  success: boolean;
  transaction?: Transaction;
  message?: string;
}

// Admin stats
export interface AdminStats {
  totalTransactions: number;
  pendingCount: number;
  completedCount: number;
  failedCount: number;
  totalAmountCompleted: number;
  todayCount: number;
  todayAmount: number;
}
