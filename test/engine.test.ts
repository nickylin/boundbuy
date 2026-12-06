import { test } from "node:test";
import assert from "node:assert/strict";
import { BoundaryEngine } from "../src/engine.ts";
import { AuditLog } from "../src/audit.ts";
import type { Boundary } from "../src/boundary.ts";

const boundary: Boundary = {
  id: "b1",
  owner: "nic",
  merchants: ["Postmark"],
  perTxCap: 100,
  monthlyCap: 150,
  currency: "USD",
  allowedBillingCycles: ["monthly"],
  requireCancellable: true,
  priceChangeTolerance: 0.05,
  expiresAt: "2027-01-01T00:00:00.000Z",
};
const now = new Date("2026-12-06T00:00:00.000Z");

test("charge inside the boundary is allowed", () => {
  const e = new BoundaryEngine();
  const d = e.decide(
    boundary,
    { merchant: "Postmark", amount: 50, currency: "USD", billingCycle: "monthly", cancellable: true },
    now,
  );
  assert.equal(d.kind, "allow");
});

test("amount over the per-transaction cap is denied", () => {
  const e = new BoundaryEngine();
  const d = e.decide(
    boundary,
    { merchant: "Postmark", amount: 101, currency: "USD", billingCycle: "monthly", cancellable: true },
    now,
  );
  assert.equal(d.kind, "deny");
});

test("monthly cap is enforced across charges", () => {
  const e = new BoundaryEngine();
  const req = { merchant: "Postmark", amount: 90, currency: "USD", billingCycle: "monthly", cancellable: true };
  assert.equal(e.decide(boundary, req, now).kind, "allow");
  assert.equal(e.decide(boundary, req, now).kind, "deny"); // 90 + 90 > 150
});

test("unknown merchant requires approval, owner can approve", () => {
  const e = new BoundaryEngine();
  const req = { merchant: "Resend", amount: 20, currency: "USD", billingCycle: "monthly", cancellable: true };
  assert.equal(e.decide(boundary, req, now).kind, "require_approval");
  const id = e.requestApproval(boundary, req);
  assert.equal(e.resolveApproval(id, true, now).kind, "allow");
  assert.equal(e.spentThisMonth("b1", now), 20);
});

test("renewal price hike beyond tolerance pauses for re-approval", () => {
  const e = new BoundaryEngine();
  const d = e.decide(
    boundary,
    {
      merchant: "Postmark", amount: 60, currency: "USD", billingCycle: "monthly", cancellable: true,
      previousPrice: 50, newPrice: 60, // +20% > 5% tolerance
    },
    now,
  );
  assert.equal(d.kind, "require_approval");
  assert.match(d.reasons.join(" "), /price moved/);
});

test("small price move inside tolerance stays allowed", () => {
  const e = new BoundaryEngine();
  const d = e.decide(
    boundary,
    {
      merchant: "Postmark", amount: 52, currency: "USD", billingCycle: "monthly", cancellable: true,
      previousPrice: 50, newPrice: 52, // +4% < 5%
    },
    now,
  );
  assert.equal(d.kind, "allow");
});

test("expired boundary denies everything", () => {
  const e = new BoundaryEngine();
  const d = e.decide(boundary, { merchant: "Postmark", amount: 10, currency: "USD", billingCycle: "monthly", cancellable: true }, new Date("2027-06-01T00:00:00.000Z"));
  assert.equal(d.kind, "deny");
});

test("non-cancellable plan requires approval when boundary requires cancellable", () => {
  const e = new BoundaryEngine();
  const d = e.decide(
    boundary,
    { merchant: "Postmark", amount: 50, currency: "USD", billingCycle: "monthly", cancellable: false },
    now,
  );
  assert.equal(d.kind, "require_approval");
});

test("every decision lands in the audit log", () => {
  const log = new AuditLog();
  const e = new BoundaryEngine(log);
  e.decide(boundary, { merchant: "Postmark", amount: 50, currency: "USD", billingCycle: "monthly", cancellable: true }, now);
  e.decide(boundary, { merchant: "Postmark", amount: 999, currency: "USD", billingCycle: "monthly", cancellable: true }, now);
  const entries = log.entries();
  assert.equal(entries.length, 2);
  assert.equal(entries[0].kind, "allow");
  assert.equal(entries[1].kind, "deny");
});
