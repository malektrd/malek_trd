# Historical replay data

This project reads the selected month's public Parquet partitions from Hugging Face, then filters and retains the chosen UTC day in the browser. The full multi-year tick archives are intentionally not committed into the Git repository or static deployment bundle; together they are several gigabytes.

- XAU/USD: [CarlosSilva1/xauusd-ticks](https://huggingface.co/datasets/CarlosSilva1/xauusd-ticks)
- USTECH CFD (Nasdaq 100 spot/CFD feed; not CME E-mini NQ futures): [CarlosSilva1/ustech-ticks](https://huggingface.co/datasets/CarlosSilva1/ustech-ticks)
- Dataset license stated by the publisher: [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/)
- Attribution: Carlos Silva, *XAU/USD Tick Data* and *USTECH (Nasdaq 100) Tick Data*, 2026. Dataset cards describe the feed as sourced from Dukascopy via Tickstory.

Tick rows contain UTC millisecond timestamps and bid/ask prices. Replay candles are aggregated in the browser from the selected day's ticks. Execution simulation uses the bid/ask stream up to the visible replay time.

Dataset publisher pages are the source of record for attribution, provenance, availability, and license updates.
