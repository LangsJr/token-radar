# Token Radar

A token launch radar: 240 pre-token protocols ranked by an implied value derived only from
the sealed DefiLlama snapshot, each with a concrete farm plan, in a sortable, filterable
dashboard with a detail view per protocol.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json|directory>
```

Writes `board.json`, `data.js`, `dashboard/`, `screenshots/` and `dossier.json` to the
output directory. Node 22.18+, standard library only, no network, deterministic.

## The model (radar-2)

```
implied = round(TVL x 0.25 x growth x maturity x chains x category x candidate)
growth   = 1 + clamp(change_7d, -70, +150) / 100 x 0.55
maturity = 0.60 + 0.50 x min(age_days, 1200) / 1200   (age unknown: 365 days)
chains   = 1 + 0.05 x min(chains - 1, 6)
category = 1.10 user-action · 1.05 curator · 0.90 bridge / liquid staking · 1.00 otherwise
candidate = 1.00 clean · 0.02 wrapped, staked, bridged or versioned product
```

The board covers the snapshot's 40-protocol watchlist, adds 158 clean pre-token protocols
the watchlist leaves out (by model score), and a tail of 42 weak candidates — wrapped,
staked or bridged products of tokens that already trade — discounted and flagged.
Live-token protocols are set aside with their market caps shown, never mixed into the ranking.
