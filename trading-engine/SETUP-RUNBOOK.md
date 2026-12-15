# MALEK TRD — Supabase and Vercel Setup Runbook

Status: prepared; external account setup is not yet completed. No live orders are sent by this release.

## 1. Connect the services
Connect the Supabase and Vercel integrations to the same accounts that own the MALEK TRD project. Do not paste service-role keys, webhook secrets, broker passwords, or API tokens into chat or GitHub.

## 2. Apply the database migration
In the Supabase project used by the MALEK TRD website:
1. Open SQL Editor.
2. Create a new query.
3. Paste the complete contents of `trading-engine/supabase-nasdaq-slot.sql`.
4. Run it once.
5. Confirm the tables `malek_nasdaq_execution_slots` and `malek_nasdaq_processed_signals` exist.
6. Confirm the functions `claim_nasdaq_slot` and `release_nasdaq_slot` exist.

The migration uses row-level locking to serialize concurrent claims. It records first-seen signal IDs so replayed alerts cannot later become executable after a slot is released.

## 3. Add Vercel server environment variables
Add these to the Vercel project that deploys this repository, for the intended environment (start with Preview, not Production):
- `NEXT_PUBLIC_SUPABASE_URL`: the Supabase project URL.
- `SUPABASE_SERVICE_ROLE_KEY`: Supabase service-role key. Server-only; never prefix with NEXT_PUBLIC.
- `MALEK_TRD_WEBHOOK_SECRET`: a newly generated long random secret (at least 32 random bytes).
- `MALEK_TRD_ACCOUNT_KEY`: a stable internal label for the account slot, e.g. `primary-demo`.

Redeploy after setting variables. Never commit their values to the repository or expose them in client-side code.

## 4. Configure TradingView (monitoring / demo only)
Use one 1-minute chart per exact feed:
- XAUUSD
- The exact NQ or MNQ futures symbol
- The exact US100/NAS100 CFD symbol

On each NASDAQ chart, set the corresponding Pine profile. Apply the same execution-feed setting on both NASDAQ charts:
- If Futures is selected for execution, choose `Futures only` on BOTH charts. The Futures chart is execution-eligible; the CFD chart remains monitoring-only.
- If CFD is selected for execution, choose `CFD only` on BOTH charts. The CFD chart is execution-eligible; the Futures chart remains monitoring-only.
- If neither should be execution-eligible during testing, choose `Monitoring only` on BOTH charts.
The active source must match exactly:
- `NASDAQ Futures (NQ/MNQ)`
- `NASDAQ CFD (US100/NAS100)`

Set the Pine input `Webhook secret` to the same value as `MALEK_TRD_WEBHOOK_SECRET` in Vercel. Create an alert using **Any alert() function call** and set its webhook URL to:
`https://<your-deployed-domain>/api/trading-router`

Do not put the secret in the URL. Do not enable live broker execution.

## 5. Expected router behavior
The endpoint accepts JSON entry/close events. Entry requires `secret`, `event`, `source`, `signal_id`, `symbol`, and `direction`. A successful HTTP response with `decision.accepted: true` means only that the database slot was reserved; it does not mean a broker order was submitted or filled.

A close event must include the same `source` and `signal_id` that own the slot. Only then will the slot be released. A mismatched close event is rejected.

## 6. Mandatory demo validation
- Apply the migration in a non-production Supabase project first.
- Verify missing/wrong secret returns 401.
- Verify malformed event returns 400.
- Send a Futures entry and confirm it is accepted.
- Send a CFD entry while Futures owns the slot and confirm it is rejected as `nasdaq_slot_occupied`.
- Replay the first signal ID after releasing the slot and confirm it is rejected as `duplicate_signal`.
- Send a close event with a wrong source or ID and confirm the slot stays occupied.
- Send the correct close event and confirm the slot becomes available.
- Send two simultaneous entry requests and confirm no more than one is accepted.
- Inspect Vercel function logs and Supabase table state after every test.

## 7. Current limitations
- This router does not place, modify, or close broker orders.
- It does not calculate position size, verify pip/tick value, detect broker fills, or reconcile partial fills.
- It does not yet release the slot automatically from broker position state. The close event is currently a controlled integration/test hook.
- TradingView alerts can be delayed, duplicated, or missed. A broker adapter must reconcile actual positions before any live deployment.
- The Pine strategy itself is still a prototype and must be compiled, visually reviewed, backtested where feasible, and forward-tested on demo.

## 8. Go-live gate
Do not enable live trading until all strategy definitions, symbol mappings, pip/tick conversions, sizing, broker execution, fill reconciliation, duplicate protection, error handling, and demo tests are complete and independently reviewed.
