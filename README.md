# BoundBuy

**The purchase agent that never crosses the line.**

BoundBuy is an open authorization boundary layer for AI agents that spend
money. The agent proposes; the boundary disposes. Every charge is checked
against rules the owner approved in advance — merchant list, per-transaction
cap, monthly cap, billing terms — and anything outside the boundary either
stops (hard limits) or pauses and asks the owner (soft limits). When a
vendor changes terms — a renewal price hike is the classic case — the agent
asks again before a single extra dollar moves.

The boundary is enforced by plain code, not by prompting the model to
behave. An agent cannot talk its way around a rule it cannot edit.

## Why

AI agents are starting to act, not just answer: they browse, write code,
send messages, and increasingly spend money. The permission systems for
this are being built inside large platforms, for large customers. An
individual developer or a small team who lets an agent act on their behalf
gets a binary choice — full access or no agent. BoundBuy is the missing
middle: scoped, revocable, auditable permission, small enough for one
person to run.

## What's here (v0.1)

- `src/boundary.ts` — the Boundary and ChargeRequest types (the spec in code)
- `src/engine.ts` — the decision engine: allow / deny / require_approval
- `src/audit.ts` — an append-only audit log of every decision, in plain language
- `SPEC.md` — the boundary model, written to be implementable in any language
- `test/` — the behavior contract, as executable tests

Coming next: term-comparison for SaaS plans (monthly vs annual math), a
virtual-card adapter interface, and integrations for common agent frameworks.

## Quick look

```ts
import { BoundaryEngine } from "./src/index.ts";

const engine = new BoundaryEngine();
const decision = engine.decide(
  {
    id: "saas-ops",
    owner: "me",
    merchants: ["Postmark"],
    perTxCap: 100,
    monthlyCap: 150,
    currency: "USD",
    allowedBillingCycles: ["monthly"],
    requireCancellable: true,
    priceChangeTolerance: 0.05,
    expiresAt: "2027-01-01T00:00:00.000Z",
  },
  { merchant: "Postmark", amount: 50, currency: "USD", billingCycle: "monthly", cancellable: true },
);

decision.kind; // "allow" | "deny" | "require_approval"
decision.reasons; // why, in plain language, also written to the audit log
```

## Run the tests

```sh
npm test   # node --test, no dependencies
```

## Origin

BoundBuy began as an idea submission to Airwallex's Agentic Banking
hackathon (October 2026): a three-stage loop of intent → approval →
checkout-and-monitor, with re-approval the moment terms change. The idea
was reviewed at the idea stage; this repository is where the design
becomes working, open code.

## License

MIT
