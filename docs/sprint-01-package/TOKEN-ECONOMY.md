# Initial Token Economy

## Product principle
Tokens pay for AI/media value, not for every tiny UI interaction.

## Initial fixed costs
These are intentionally centralized so they can change without changing product logic.

```text
EXPORT = 10

AI_HELP = 3

SMART_EDIT = 5

FX_APPLICATION = 1

PLAYER_TRACKING = 5

CONTENT_PURCHASE = variable, Phase 2
```

These are starting hypotheses, not final prices.

## Bundle concept
A customer-facing bundle should contain:
- selected clip/content entitlement
- 3 FX applications
- AI help
- one export (10 tokens)
- 10 bonus tokens

The bonus tokens create a reason to return.

## Rules
- Preview is free.
- Showing a token cost must happen before a spend.
- Spend requires explicit user confirmation.
- AI proposal does not spend tokens until accepted.
- Failed operations should not consume tokens.
- Refunds are ledger entries.
- Production token balance must be server-authoritative.

## Phase 1
Mock token balance and ledger.

## Phase 2
Persist token ledger in database.

## Later
Connect subscription purchases and marketplace content purchases.
