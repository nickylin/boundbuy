// The Boundary: a set of spending rules an owner approves in advance.
// An agent acting under a Boundary may move money only inside it.

export interface Boundary {
  id: string;
  owner: string;
  /** Merchants the agent may pay without asking. Empty = none pre-approved. */
  merchants: string[];
  /** Hard cap for a single charge, in `currency`. */
  perTxCap: number;
  /** Hard cap for total charges per calendar month, in `currency`. */
  monthlyCap: number;
  currency: string;
  /** Billing cycles the agent may accept, e.g. ["monthly"]. */
  allowedBillingCycles: string[];
  /** If true, plans that cannot be cancelled at any time need approval. */
  requireCancellable: boolean;
  /**
   * How much a merchant's price may move versus the last approved price
   * before the agent must pause and ask again. 0.05 = 5%.
   */
  priceChangeTolerance: number;
  /** ISO timestamp after which the boundary no longer authorizes anything. */
  expiresAt: string;
}

export interface ChargeRequest {
  merchant: string;
  amount: number;
  currency: string;
  billingCycle: string; // "monthly" | "annual" | "one-time" | ...
  cancellable: boolean;
  /** The merchant's previously approved unit price, if this is a renewal. */
  previousPrice?: number;
  /** The merchant's new unit price, if this is a renewal. */
  newPrice?: number;
}

export type DecisionKind = "allow" | "deny" | "require_approval";

export interface Decision {
  kind: DecisionKind;
  reasons: string[];
  boundaryId: string;
  at: string; // ISO timestamp
  request: ChargeRequest;
}

export function isExpired(b: Boundary, now: Date): boolean {
  return now.getTime() > new Date(b.expiresAt).getTime();
}

/** Key for monthly spend tracking: boundary + year-month. */
export function monthKey(boundaryId: string, now: Date): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${boundaryId}:${y}-${m}`;
}
