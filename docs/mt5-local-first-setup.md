# MALEK TRD — Local-first MT5 multi-broker test

## Goal
Run the first integration on the existing Windows computer at no VPS cost. The architecture is multi-broker from the start; FTMO-Demo is the first test account, not a hard-coded broker dependency.

## Supported adapter identities
- FTMO (MT5)
- Vantage (MT5)
- Exness (MT5)
- The5ers (MT5)
- Generic MT5 for other brokers

The broker brand is metadata. The exact MT5 server label must be taken from the broker MT5 login screen and stored per account. Never guess a server name from the brand. Platforms other than MT5 are outside this adapter.

## Free local test flow
1. Install/open the broker official MetaTrader 5 terminal on Windows.
2. Sign in to the FTMO-Demo account inside MT5 itself. Do not enter the trading password or investor password into the MALEK TRD website.
3. In MALEK TRD, create/select a trading account with platform MT5 and broker FTMO.
4. Use the MT5 automatic synchronization pairing action to create a one-time device pairing token.
5. Configure the read-only MALEK TRD Expert Advisor in that MT5 terminal with the pairing token and the Preview /api/mt5-sync URL. Allow that HTTPS URL in MT5 Expert Advisors WebRequest list.
6. Attach the EA to a chart and confirm that the Preview account snapshot and deal history update. The EA must not contain order placement or modification functions.

Repeat with a separate terminal instance/profile and a separate MALEK TRD trading-account record for every additional MT5 account. The account own server label is the source of truth.

## Security boundaries
- The browser receives a one-time device token; the database stores only its SHA-256 hash.
- The MT5 EA sends snapshots and closed deals over HTTPS using that token.
- The EA is read-only. Never add trade execution calls to this integration.
- Do not paste credentials or device tokens into support chats, source control, screenshots, or logs.
- The central investor-password gateway is intentionally disabled until its encryption key, secret configuration, worker, and end-to-end security tests have been completed. The local EA pairing flow is the current test path.

## Limits of the current phase
This registry provides broker identity/adapter selection for MT5 ingestion. It does not claim every broker has been live-tested. Each broker still needs a demo-account connection test, server-name verification, timestamp/DST validation, and deal-history reconciliation before production support is advertised.