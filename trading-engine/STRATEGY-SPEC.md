# MALEK TRD — Strategy Specification

Status: specification baseline only. This document does not enable live trading.

## Markets and operating mode
- Monitor XAUUSD, NASDAQ Futures (NQ/MNQ), and NASDAQ CFD (e.g. US100/NAS100) as separate chart/instrument feeds.
- Use one TradingView chart/indicator instance per exact symbol. Futures and CFD signals must remain separately identified; do not treat their prices, ticks, pip values, or contract sizes as interchangeable.
- Keep symbol-specific settings configurable. Exact broker/data-provider symbol names, tick size, pip convention, and contract specifications must be supplied before execution integration.
- The Pine prototype includes selectable profiles: Gold uses 25-point level spacing; either NASDAQ profile uses 100-point spacing. These are initial grid defaults and still require visual validation.
- TradingView signals are intended to be delivered through alerts/webhooks. Pine Script alone does not place broker orders.

## Setup sequence

### 1. Price levels
- Gold: monitor levels spaced every USD 25.
- NASDAQ: monitor levels spaced every 100 index points.
- Level generation and anchoring rules must be made deterministic in code and visually validated.

### 2. M30 confirmation
- Evaluate the second half-hour M30 candle (the candle beginning at :30 and closing at :00).
- For a short: price tests a supply level; the full candle body must remain below the level and the candle must close bearish.
- For a long: price tests a demand level; the full candle body must remain above the level and the candle must close bullish.

### 3. M5 zone selection
- After M30 confirmation, identify FVG and/or order-block zones on M5.
- Select the zone whose nearest edge is closest to the confirmed price level.
- If distances are equal, prefer FVG.
- User instruction: do not invalidate a selected zone merely because price wicks through it or closes beyond it. The exact zone-retention and setup-expiry lifecycle must still be tested.

### 4. Setup expiry
- The setup expires two hours after the close of its qualifying M30 candle if no trade has triggered.

### 5. M1 market-structure shift and retest
- Wait for price to return to the selected M5 zone.
- Short: require an M1 bearish MSS confirmed by a candle close fully below the relevant internal swing low.
- Long: require an M1 bullish MSS confirmed by a candle close fully above the relevant internal swing high.
- A wick-only break does not qualify.
- After the MSS close, wait for a retest of the broken structure level.
- Require a rejection candle on M1 at the retest. Either a Pin Bar OR an Engulfing candle is sufficient; both are not required.
- Entry is considered only after the qualifying rejection candle closes.

## Risk and target
- Risk per trade: 2% of account equity, as specified by the user. Position size must be calculated from the monetary risk budget and the instrument's verified pip/tick value.
- Fixed stop-loss distance: exactly 50 pips from the actual entry price, regardless of the rejection candle, swing, or M5 zone location.
- Reward-to-risk target: 1:1.5, therefore 75 pips from entry when the stop is 50 pips.
- Do not move the stop to a structural point; the fixed 50-pip distance takes precedence.
- IMPORTANT: a universal pip-to-price conversion cannot safely be assumed for XAUUSD and NASDAQ. Define this per exact broker symbol/instrument before calculating prices or placing orders. NASDAQ CFD and futures use different contract/tick conventions, and some providers may not define a conventional pip for the instrument.
- Reject execution if the instrument's pip convention or pip/tick value is unknown or cannot be mapped reliably to price and monetary risk.
- Risk baseline previously confirmed: 2% per trade; Gold and one NASDAQ execution stream may be open together (4% combined).
- Monitor NASDAQ Futures and NASDAQ CFD in parallel, but permit only one NASDAQ execution stream at a time. The selected execution feed risks 2%; the other feed remains monitoring-only. Gold may independently risk 2%, so the planned maximum combined exposure remains 4% when Gold and one NASDAQ trade are both open.
- The Pine prototype exposes a NASDAQ execution-feed selector (Futures only / CFD only / Monitoring only) and separate monitor vs execution-eligible alert conditions. This is a signal label/filter only: a downstream execution router must enforce a single account-wide NASDAQ trade slot and reject duplicate or competing Futures/CFD entries. Pine chart instances cannot coordinate that account-wide lock by themselves.

## Unresolved implementation decisions
1. Exact broker/data-provider symbols for XAUUSD, NQ/MNQ, and US100/NAS100.
2. Broker-specific pip/tick conversion and pip/tick value for each exact symbol.
3. Which NASDAQ feed should be selected for execution (Futures or CFD); both remain monitored, but only one is execution-eligible at a time.
4. Formal Pin Bar thresholds (wick/body ratio, wick direction, candle range).
5. Formal Engulfing definition (body engulfing vs full-range engulfing).
6. Deterministic internal swing/MSS detection rules.
7. Time zone and trading-session filters.

## Safety and deployment
- Build and validate alerts in TradingView first.
- Backtest where the data model permits, then forward-test on demo.
- Do not enable live execution until broker mapping, pip/tick conversion, position sizing, duplicate-alert protection, and failure handling have been tested.
- Never commit broker credentials, API keys, or Telegram bot tokens. Store secrets in deployment environment variables.


## Central NASDAQ signal gate (implemented as a first server-side layer)
- `api/trading-router.js` accepts authenticated TradingView webhook events and calls Supabase RPC functions.
- `trading-engine/supabase-nasdaq-slot.sql` creates an atomic, per-account NASDAQ slot shared by Futures and CFD. Concurrent entry requests are serialized by a row lock; only one source can claim the slot.
- Duplicate signal IDs are rejected. A close event releases the slot only when both source and signal ID match the active owner.
- Required Vercel/server environment variables: `MALEK_TRD_WEBHOOK_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`. Optional `MALEK_TRD_ACCOUNT_KEY` defaults to `primary`. The service-role key and webhook secret must never be committed to Git or exposed as public client variables.
- TradingView's private alert setting must contain the same webhook secret; the Pine source contains only an empty input field, not the secret itself.
- Deployment requires manually running the SQL migration in Supabase and setting server environment variables. These steps have not been performed from this repository.
- This gate reserves a signal slot only. It does not send broker orders, verify fills, calculate lots, or automatically know when a broker position closes. Until a broker adapter is implemented, a matching authenticated close event must be sent to release the slot. Do not treat an accepted gate response as a filled trade.
- A downstream execution adapter must only submit an order after an `accepted: true` decision, and must handle broker rejection, partial fills, reconnects, and close events safely.
