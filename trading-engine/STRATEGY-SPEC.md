# MALEK TRD — Strategy Specification

Status: specification baseline only. This document does not enable live trading.

## Markets and operating mode
- Monitor XAUUSD and NASDAQ independently and concurrently.
- Keep symbol-specific settings configurable. The exact NASDAQ instrument (CFD or futures), broker symbol names, tick size, pip convention, and contract specifications must be supplied before execution integration.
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
- Concurrent exposure rule is not yet specified: if both markets trigger at once, 2% risk per trade could mean 4% combined open risk.

## Unresolved implementation decisions
1. Exact NASDAQ instrument and symbol (CFD vs futures).
2. Broker-specific pip/tick conversion and pip/tick value for both markets.
3. Whether simultaneous XAUUSD and NASDAQ trades may each risk 2% (up to 4% combined), or whether 2% is a combined exposure cap.
4. Formal Pin Bar thresholds (wick/body ratio, wick direction, candle range).
5. Formal Engulfing definition (body engulfing vs full-range engulfing).
6. Deterministic internal swing/MSS detection rules.
7. Time zone and trading-session filters.
8. Whether a separate TradingView chart/alert instance will be used for each instrument, or a monitoring indicator will publish both symbols' signals.

## Safety and deployment
- Build and validate alerts in TradingView first.
- Backtest where the data model permits, then forward-test on demo.
- Do not enable live execution until broker mapping, pip/tick conversion, position sizing, duplicate-alert protection, and failure handling have been tested.
- Never commit broker credentials, API keys, or Telegram bot tokens. Store secrets in deployment environment variables.
