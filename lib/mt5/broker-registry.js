/**
 * Broker adapter registry for the MT5 read-only ingestion path.
 * Broker identity is metadata only; the account owner supplies the exact MT5 server.
 */
const BROKER_ADAPTERS = Object.freeze({
  mt5_generic: { id: "mt5_generic", label: "MetaTrader 5 (Generic)", protocol: "mt5", serverRequired: true, readOnly: true, brokers: ["custom"] },
  ftmo: { id: "ftmo", label: "FTMO", protocol: "mt5", serverRequired: true, readOnly: true, brokers: ["ftmo"] },
  vantage: { id: "vantage", label: "Vantage", protocol: "mt5", serverRequired: true, readOnly: true, brokers: ["vantage"] },
  exness: { id: "exness", label: "Exness", protocol: "mt5", serverRequired: true, readOnly: true, brokers: ["exness"] },
  the5ers: { id: "the5ers", label: "The5ers", protocol: "mt5", serverRequired: true, readOnly: true, brokers: ["the5ers", "the 5ers"] }
});
function normalizeBrokerName(value) { return String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
function resolveBrokerAdapter(value) {
  const normalized = normalizeBrokerName(value);
  for (const adapter of Object.values(BROKER_ADAPTERS)) {
    if (adapter.brokers.some(name => normalizeBrokerName(name) === normalized)) return adapter;
  }
  return BROKER_ADAPTERS.mt5_generic;
}
function listBrokerAdapters() {
  return Object.values(BROKER_ADAPTERS).map(({ id, label, protocol, serverRequired, readOnly }) => ({ id, label, protocol, serverRequired, readOnly }));
}
module.exports = { BROKER_ADAPTERS, normalizeBrokerName, resolveBrokerAdapter, listBrokerAdapters };