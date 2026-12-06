import {
  type Boundary,
  type ChargeRequest,
  type Decision,
  isExpired,
  monthKey,
} from "./boundary.ts";
import { AuditLog } from "./audit.ts";

// The decision engine. Pure rules, no model in the loop: the boundary is
// enforced by code the agent cannot talk its way around.
//
// Hard limits (deny): expired boundary, wrong currency, per-transaction
// cap, monthly cap. Everything else that is not clearly inside the
// boundary pauses for the owner (require_approval) instead of guessing.

export class BoundaryEngine {
  private spent = new Map<string, number>(); // monthKey -> total allowed
  private pending = new Map<string, { boundary: Boundary; request: ChargeRequest }>();
  private seq = 0;
  private audit: AuditLog;

  constructor(audit: AuditLog = new AuditLog()) {
    this.audit = audit;
  }

  decide(b: Boundary, req: ChargeRequest, now: Date = new Date()): Decision {
    const reasons: string[] = [];
    let kind: Decision["kind"] = "allow";

    const deny = (r: string) => {
      kind = "deny";
      reasons.push(r);
    };
    const ask = (r: string) => {
      if (kind === "allow") kind = "require_approval";
      reasons.push(r);
    };

    if (isExpired(b, now)) deny(`boundary ${b.id} expired at ${b.expiresAt}`);
    if (req.currency !== b.currency)
      deny(`currency ${req.currency} is not the boundary currency ${b.currency}`);
    if (req.amount > b.perTxCap)
      deny(`amount ${req.amount} exceeds per-transaction cap ${b.perTxCap}`);

    const key = monthKey(b.id, now);
    const monthSpent = this.spent.get(key) ?? 0;
    if (monthSpent + req.amount > b.monthlyCap)
      deny(
        `monthly cap ${b.monthlyCap} would be exceeded (already spent ${monthSpent})`,
      );

    if (kind === "allow") {
      if (!b.merchants.includes(req.merchant))
        ask(`merchant "${req.merchant}" is not in the approved list`);
      if (!b.allowedBillingCycles.includes(req.billingCycle))
        ask(`billing cycle "${req.billingCycle}" is not approved`);
      if (b.requireCancellable && !req.cancellable)
        ask(`plan is not cancellable, boundary requires cancellable plans`);

      // Renewal price movement: the "ask again the moment terms change" rule.
      if (req.previousPrice !== undefined && req.newPrice !== undefined && req.previousPrice > 0) {
        const change = (req.newPrice - req.previousPrice) / req.previousPrice;
        if (change > b.priceChangeTolerance)
          ask(
            `price moved +${(change * 100).toFixed(1)}%, beyond the ${(b.priceChangeTolerance * 100).toFixed(0)}% tolerance`,
          );
      }
    }

    if (kind === "allow") reasons.push("inside the approved boundary");

    const decision: Decision = {
      kind,
      reasons,
      boundaryId: b.id,
      at: now.toISOString(),
      request: req,
    };
    this.audit.record(decision);

    if (kind === "allow") {
      this.spent.set(key, monthSpent + req.amount);
    }
    return decision;
  }

  /** Park a request for the owner. Returns an approval id. */
  requestApproval(b: Boundary, req: ChargeRequest): string {
    const id = `appr-${++this.seq}`;
    this.pending.set(id, { boundary: b, request: req });
    return id;
  }

  /**
   * The owner resolves a parked request. On approval the charge is
   * recorded against the monthly cap and returned as an allow decision.
   */
  resolveApproval(id: string, approved: boolean, now: Date = new Date()): Decision {
    const item = this.pending.get(id);
    if (!item) throw new Error(`unknown approval id ${id}`);
    this.pending.delete(id);
    const decision: Decision = {
      kind: approved ? "allow" : "deny",
      reasons: [approved ? `owner approved ${id}` : `owner denied ${id}`],
      boundaryId: item.boundary.id,
      at: now.toISOString(),
      request: item.request,
    };
    this.audit.record(decision);
    if (approved) {
      const key = monthKey(item.boundary.id, now);
      this.spent.set(key, (this.spent.get(key) ?? 0) + item.request.amount);
    }
    return decision;
  }

  spentThisMonth(boundaryId: string, now: Date = new Date()): number {
    return this.spent.get(monthKey(boundaryId, now)) ?? 0;
  }
}
