# BoundBuy Boundary Specification v0.1

A **Boundary** is a set of spending rules an owner approves in advance for
an AI agent. The agent may move money only inside the boundary. This
document is the language-neutral model; `src/` is the reference
implementation.

## The Boundary

| Field | Meaning |
|---|---|
| `id` | Identifier of this boundary |
| `owner` | Who approved it |
| `merchants` | Merchants payable without asking (may be empty) |
| `perTxCap` | Maximum amount for a single charge |
| `monthlyCap` | Maximum total per calendar month |
| `currency` | The only currency the boundary authorizes |
| `allowedBillingCycles` | e.g. `monthly`, `annual`, `one-time` |
| `requireCancellable` | If true, non-cancellable plans need approval |
| `priceChangeTolerance` | Fractional price movement tolerated on renewal before re-approval (0.05 = 5%) |
| `expiresAt` | After this moment the boundary authorizes nothing |

## Decisions

Every charge request resolves to exactly one decision:

- **allow** — clearly inside the boundary. The charge is recorded against
  the monthly cap.
- **deny** — a hard limit was hit: expired boundary, wrong currency,
  per-transaction cap, or monthly cap. The owner cannot be asked to
  override a deny inside the same request; changing the outcome means
  changing the boundary.
- **require_approval** — not clearly inside: an unlisted merchant, an
  unapproved billing cycle, a non-cancellable plan, or a renewal price
  that moved beyond tolerance. The request is parked until the owner
  approves or denies it; either resolution is audited.

## The re-approval rule

On renewal, if the merchant's price moved by more than
`priceChangeTolerance` versus the last approved price, the charge pauses
for re-approval — even if every other rule passes. Terms changing is
itself the event that requires a human.

## Audit

Every decision — allow, deny, approval requested, approval resolved — is
appended to an audit log with the request, the decision, the reasons in
plain language, and a timestamp. The log is append-only: entries are
never edited or removed.

## Design principles

1. **Enforcement lives outside the model.** Rules are evaluated by code
   the agent cannot modify or persuade.
2. **Hard limits deny; ambiguity asks.** The engine never guesses its way
   into spending money.
3. **A boundary expires.** Permission is a lease, not a deed.
4. **The log is for the owner, not the engineer.** Reasons are written to
   be read by the person whose money it is.
