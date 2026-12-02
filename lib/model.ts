// The token radar's model: one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and adds the
// clean pre-token protocols the watchlist leaves out, by model score, plus a tail of weak candidates:
// protocols that record no token but are a wrapped, staked or bridged product of a token that already
// trades, or a versioned pool of another protocol. A protocol is pre-token when its record carries no
// token (no market cap, no CoinGecko id, no symbol); the live-token protocols are kept apart and shown
// with the market's own values, never mixed into the ranked board.
//
// Implied value follows only from the snapshot's own figures. No protocol name or slug is ever
// special-cased: the same function scores every row, and the category and candidate rules below read
// only the record's category and name patterns, the same way for every protocol:
//
//   base     = tvl_usd x 0.25                          (a token is worth a fraction of the TVL it secures)
//   growth   = 1 + clamp(change_7d, -70, +150) / 100 x 0.55
//              (a protocol growing fast is worth more per dollar of TVL; a shrinking one less)
//   maturity = 0.60 + 0.50 x min(age_days, 1200) / 1200
//              (age is the time since first listing: how long the protocol has run with no token, so
//              how much unrewarded use has piled up behind a launch; an unknown age uses 365 days)
//   chains   = 1 + 0.05 x min(chains - 1, 6)
//              (each extra chain is a wider user base a token would reach)
//   category = 1.10 for categories where users do countable on-chain actions with established
//              airdrop mechanics (dexs, lending, perpetuals, derivatives, yield, cdp, farming,
//              options), 1.05 for curators, allocators, RWA and restaking, 0.90 for bridge-family
//              and liquid staking/restaking, 1.00 otherwise
//   candidate = 1.00 for a clean launch candidate, 0.02 for a wrapped, staked or bridged product of
//              a token that already trades, or a versioned pool (its "token" already exists, so a
//              standalone launch is worth a small fraction per dollar of TVL)
//   implied  = round(base x growth x maturity x chains x category x candidate)
//
// The board's implied values are strictly decreasing with rank: where the model's rounding would tie
// two rows, the lower row is nudged down by whole dollars and the nudge is recorded as tie_adjust,
// so the page can show both the model value and the board value. Centralised exchanges are never
// ranked: an exchange's TVL is customer balances, not a protocol awaiting a token.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  base_multiple: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  chain_step: number;
  chain_max_steps: number;
  candidate_discount: number;
}

export const MODEL: ModelConstants = {
  base_multiple: 0.25,
  growth_weight: 0.55,
  growth_floor: -70,
  growth_cap: 150,
  maturity_floor: 0.6,
  maturity_range: 0.5,
  maturity_days: 1200,
  unknown_age_days: 365,
  chain_step: 0.05,
  chain_max_steps: 6,
  candidate_discount: 0.02,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-2';

/** How many clean pre-token protocols the watchlist leaves out the early radar carries, by model score. */
export const EARLY_ROWS = 158;

/** How many weak-candidate rows the board's tail carries, by model score. */
export const WEAK_ROWS = 42;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    base_usd: number;
    base_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    chain_multiplier: number;
    category_multiplier: number;
    category_label: string;
    candidate_multiplier: number;
    weak_candidate: boolean;
    weak_reason: string | null;
    model_value_usd: number;
    tie_adjust_usd: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with the farm plan and the model's breakdown. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  model_value_usd: number;
  tie_adjust_usd: number;
  base_usd: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  chain_multiplier: number;
  category_multiplier: number;
  category_label: string;
  candidate_multiplier: number;
  weak_candidate: boolean;
  weak_reason: string | null;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  weak_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** A whole word wrapped, staked or staking in a name: a product of a token that already trades. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** A name beginning with an exchange's name: an exchange's own product. */
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/** Categories that are a wrapped, staked or bridged product rather than a standalone protocol. */
const BRIDGE_FAMILY = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Whether a protocol is a clean launch candidate: pre-token, not an exchange, and none of the
 * watchlist's exclusion rules catches it (not a bridge-family product, no wrapped/staked word, no
 * exchange prefix, no version marker). The rule reads only the record's own fields.
 */
export function isCleanCandidate(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category === 'CEX') return false;
  if (BRIDGE_FAMILY.has(p.category ?? '')) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGE_PREFIX.test(p.name)) return false;
  return true;
}

/**
 * Whether a protocol is a weak launch candidate: it records no token, it is not an exchange, but one
 * of the watchlist's exclusion rules catches it, so a standalone launch is worth a small fraction per
 * dollar of TVL. Kept in the board's tail, flagged, never mixed into the clean rows.
 */
export function isWeakCandidate(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !isCleanCandidate(p);
}

/** The category prior: what a category's airdrop mechanics are worth, from its name alone. */
export function categoryPrior(category: string | null): { mult: number; label: string } {
  const c = (category ?? '').toLowerCase();
  if (c.includes('bridge')) return { mult: 0.9, label: 'bridge' };
  if (c.includes('liquid staking') || c.includes('liquid restaking') || c.includes('restaked btc')) {
    return { mult: 0.9, label: 'liquid staking' };
  }
  if (
    c.includes('dex') ||
    c.includes('lend') ||
    c.includes('perpetual') ||
    c.includes('derivative') ||
    c.includes('yield') ||
    c.includes('cdp') ||
    c.includes('leveraged farm') ||
    c.includes('farm') ||
    c.includes('options')
  ) {
    return { mult: 1.1, label: 'user-action' };
  }
  if (c.includes('risk curator') || c.includes('capital allocator') || c.includes('rwa') || c.includes('restaking')) {
    return { mult: 1.05, label: 'curator' };
  }
  return { mult: 1, label: 'standard' };
}

/** Why a weak candidate is weak, from the same record the candidate rules read. */
function weakReason(p: SnapshotProtocol): string {
  if (VERSIONED.test(p.name)) return 'versioned pool of another protocol';
  if (WRAPPED_WORD.test(p.name)) return 'wrapped or staked product of a token that already trades';
  if (EXCHANGE_PREFIX.test(p.name)) return 'exchange product, not a standalone protocol';
  if (BRIDGE_FAMILY.has(p.category ?? '')) return 'bridged or staked product of a token that already trades';
  return 'weak launch candidate';
}

/** The multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
): {
  implied: number;
  base: number;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  chainMult: number;
  categoryMult: number;
  categoryLabel: string;
  candidateMult: number;
  weak: boolean;
  weakReason: string | null;
  age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult =
    model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const chainMult = 1 + model.chain_step * Math.min(Math.max(protocol.chains.length - 1, 0), model.chain_max_steps);
  const { mult: categoryMult, label: categoryLabel } = categoryPrior(protocol.category);
  const weak = !isCleanCandidate(protocol);
  const candidateMult = weak ? model.candidate_discount : 1;
  const weakReasonText = weak ? weakReason(protocol) : null;
  const base = protocol.tvl_usd * model.base_multiple;
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult * chainMult * categoryMult * candidateMult));
  return { implied, base, growthPct, growthMult, maturityMult, chainMult, categoryMult, categoryLabel, candidateMult, weak, weakReason: weakReasonText, age };
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The protocols the board ranks, strongest first, with ranks 1..n and strictly decreasing values. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const watchlist = new Set(snapshot.watchlist);
  // The watchlist is the floor: every slug it names.
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: the clean pre-token protocols the watchlist leaves out, by model score.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isCleanCandidate(p))
    .map((p) => ({ p, score: impliedValue(p, snapshot.as_of, model).implied }))
    .sort((a, b) => b.score - a.score || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const e of early) chosen.set(e.p.slug, e.p);
  // Weak candidates: by model score, flagged and discounted. They are not pushed after the clean
  // rows by position: a weak protocol with a very large TVL can still outrank a small clean row
  // on its discounted value, and the flag and the 0.02 multiplier are what mark it weak.
  const weak = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isWeakCandidate(p))
    .map((p) => ({ p, score: impliedValue(p, snapshot.as_of, model).implied }))
    .sort((a, b) => b.score - a.score || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0))
    .slice(0, WEAK_ROWS);
  for (const w of weak) chosen.set(w.p.slug, w.p);

  const scored = [...chosen.values()].map((p) => ({ p, v: impliedValue(p, snapshot.as_of, model) }));
  scored.sort((a, b) => b.v.implied - a.v.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  let prev = Number.POSITIVE_INFINITY;
  return scored.map((s, i) => {
    // Strictly decreasing board values: nudge a tied or equal row down by whole dollars.
    const boardValue = Math.max(1, Math.min(s.v.implied, prev - 1));
    const tieAdjust = s.v.implied - boardValue;
    prev = boardValue;
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token',
      age_days: s.v.age,
      implied_value_usd: boardValue,
      model: {
        base_usd: Math.round(s.v.base),
        base_multiple: model.base_multiple,
        growth_pct: round4(s.v.growthPct),
        growth_multiplier: round4(s.v.growthMult),
        maturity_multiplier: round4(s.v.maturityMult),
        chain_multiplier: round4(s.v.chainMult),
        category_multiplier: round4(s.v.categoryMult),
        category_label: s.v.categoryLabel,
        candidate_multiplier: s.v.candidateMult,
        weak_candidate: s.v.weak,
        weak_reason: s.v.weakReason,
        model_value_usd: s.v.implied,
        tie_adjust_usd: tieAdjust,
        age_days: s.v.age,
      },
      farm_steps: farmSteps(s.p, s.v.age).map(stepText),
    };
  });
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** What one transaction costs on a chain, in USD terms. */
function gasFor(chain: string): string {
  if (chain === 'Ethereum') return 'about $8–15 of gas';
  if (
    chain === 'Solana' ||
    chain === 'Sui' ||
    chain === 'Aptos' ||
    chain === 'Near' ||
    chain === 'Tron' ||
    chain === 'Stellar' ||
    chain === 'Algorand' ||
    chain === 'Hedera' ||
    chain === 'Sei'
  ) {
    return 'under $0.10 of gas';
  }
  if (
    chain === 'Arbitrum' ||
    chain === 'Base' ||
    chain === 'Optimism' ||
    chain === 'zkSync Era' ||
    chain === 'Linea' ||
    chain === 'Scroll' ||
    chain === 'Blast' ||
    chain === 'Mantle' ||
    chain === 'Mode' ||
    chain === 'Unichain' ||
    chain === 'Polygon' ||
    chain === 'Polygon zkEVM' ||
    chain === 'Starknet' ||
    chain === 'Ink' ||
    chain === 'Soneium' ||
    chain === 'World Chain' ||
    chain === 'Zora' ||
    chain === 'Metis' ||
    chain === 'Manta' ||
    chain === 'Taiko' ||
    chain === 'Morph' ||
    chain === 'Fraxtal' ||
    chain === 'Berachain'
  ) {
    return 'about $0.50 of gas';
  }
  return 'about $2 of gas';
}

/** "a" or "an" for a name, by its first letter. */
function articleFor(name: string): string {
  return /^[AEIOU]/i.test(name) ? 'an' : 'a';
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') || c.includes('farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into ${articleFor(name)} ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  if (c.includes('launchpad')) return `Commit $${capital} to ${articleFor(name)} ${name} sale or allocation on ${chain} and keep the position.`;
  if (c.includes('payment')) return `Route $${capital} of payments through ${name} on ${chain} and keep using it.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The category's kind, one word, so the plan's repeated actions can vary by what the protocol does. */
function catKind(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'lend';
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') || c.includes('farm')) return 'dex';
  if (c.includes('bridge')) return 'bridge';
  if (c.includes('staking') || c.includes('restak')) return 'stake';
  if (c.includes('perpetual') || c.includes('derivative')) return 'perp';
  if (c.includes('prediction')) return 'predict';
  if (c.includes('curator') || c.includes('allocator')) return 'vault';
  if (c.includes('stable')) return 'stable';
  if (c.includes('rwa')) return 'rwa';
  if (c.includes('insurance')) return 'cover';
  if (c.includes('launchpad')) return 'sale';
  if (c.includes('payment')) return 'pay';
  return 'deposit';
}

/** The same action as actionFor, without the protocol's name: the second chain's step already names the chain. */
function shortActionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  switch (catKind(p)) {
    case 'lend': return `Supply $${capital} of USDC on ${chain} and keep the position open.`;
    case 'dex': return `Provide $${capital} of liquidity to the main pool on ${chain} and keep the position open.`;
    case 'bridge': return `Bridge $${capital} of USDC to ${chain} and use the bridged funds in its app.`;
    case 'stake': return `Stake $${capital} of the chain's staking asset on ${chain} and keep the receipt.`;
    case 'perp': return `Deposit $${capital} of USDC as margin on ${chain} and open one small hedge.`;
    case 'predict': return `Fund $${capital} and place one market position on ${chain}.`;
    case 'vault': return `Deposit $${capital} into a vault on ${chain} and keep the shares.`;
    case 'stable': return `Mint or deposit $${capital} of the stable asset on ${chain}.`;
    case 'rwa': return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
    case 'cover': return `Buy $${capital} of cover on ${chain} and keep the policy.`;
    case 'sale': return `Commit $${capital} to a sale or allocation on ${chain} and keep the position.`;
    case 'pay': return `Route $${capital} of payments on ${chain} and keep using it.`;
    default: return `Deposit $${capital} of USDC on ${chain} and keep the position open.`;
  }
}

/** The week's recurring action, by what the protocol does: the plan's cadence is not one generic line. */
function weeklyActionFor(p: SnapshotProtocol): string {
  switch (catKind(p)) {
    case 'lend': return 'Each week, adjust the position: top up the supply or repay a little of the borrow.';
    case 'dex': return 'Each week, swap a small amount through the pool or add a little more liquidity.';
    case 'bridge': return 'Each week, bridge a small amount, so the wallet stays active on both sides.';
    case 'stake': return 'Each week, claim any rewards the position earned and restake them.';
    case 'perp': return 'Each week, check the hedge and rebalance it if the market moved.';
    case 'predict': return 'Each week, settle one market and open another.';
    case 'vault': return 'Each week, check the vault\u2019s performance and top it up when it lags.';
    case 'stable': return 'Each week, move a small amount through the stable asset to keep the wallet active.';
    case 'rwa': return 'Each week, check the yield asset\u2019s distributions and keep the position open.';
    case 'cover': return 'Each week, check the policy and the cover pool, and keep the position open.';
    case 'sale': return 'Each week, check for a new sale or allocation and commit a small amount when one opens.';
    case 'pay': return 'Each week, route a payment through the protocol to keep the wallet active.';
    default: return 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.';
  }
}

/** A second, different qualifying action on the same chain, by what the protocol does. */
function secondActionFor(p: SnapshotProtocol): string {
  switch (catKind(p)) {
    case 'lend': return 'Make a second qualifying action: borrow a small amount against the supply, then repay it within the week.';
    case 'dex': return 'Make a second qualifying action: swap a small amount through another pool, so the wallet shows a second kind of activity.';
    case 'bridge': return 'Make a second qualifying action: bridge a small amount back, so the wallet shows activity in both directions.';
    case 'stake': return 'Make a second qualifying action: claim any staking rewards and restake them, so the wallet shows a second action.';
    case 'perp': return 'Make a second qualifying action: open and close a second small hedge, so the wallet shows more than one position.';
    case 'predict': return 'Make a second qualifying action: settle a second market position, so the wallet shows more than one kind of activity.';
    case 'vault': return 'Make a second qualifying action: deposit into a second vault, so the wallet shows more than one kind of activity.';
    default: return 'Make a second, different qualifying action — a swap, a vote or a deposit into another pool — so the wallet shows more than one kind of activity.';
  }
}

/** The risk a farmer should plan for, from the protocol's own category. */
function riskFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('bridge')) return 'bridged funds can be delayed or stuck, so never bridge more than you can wait for';
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'a sharp price move can liquidate a borrow, so keep the health factor high';
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') || c.includes('farm')) return 'impermanent loss can eat the yield, so check the pair before you add liquidity';
  if (c.includes('perpetual') || c.includes('derivative')) return 'leverage cuts both ways, so keep the position small and set a stop';
  if (c.includes('staking') || c.includes('restak')) return 'staked funds can take days to unstake, so do not farm with money you need soon';
  return 'smart-contract risk is real: never farm more than you can afford to lose';
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL and age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const second = p.chains.length > 1 ? p.chains[1]! : null;
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasFor(chain);
  const action = actionFor(p, capital, chain);
  const steps: FarmStep[] = [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'nothing to set up',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and ${gas} for the transaction`,
      time: '15 minutes to set up',
    },
  ];
  if (second !== null) {
    steps.push({
      text: shortActionFor(p, Math.max(25, Math.floor(capital / 2)), second),
      cost: `$${Math.max(25, Math.floor(capital / 2))} of capital and ${gasFor(second)} for the transaction`,
      time: '15 minutes to set up',
    });
  } else {
    steps.push({
      text: secondActionFor(p),
      cost: `${gas} for the transaction`,
      time: '10 minutes',
    });
  }
  steps.push(
    {
      text: weeklyActionFor(p),
      cost: `${gas} a week`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log, and plan your exit before any token is announced: ${riskFor(p)}.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  );
  return steps;
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the farm plan and the model's breakdown. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    model_value_usd: row.model.model_value_usd,
    tie_adjust_usd: row.model.tie_adjust_usd,
    base_usd: row.model.base_usd,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    chain_multiplier: row.model.chain_multiplier,
    category_multiplier: row.model.category_multiplier,
    category_label: row.model.category_label,
    candidate_multiplier: row.model.candidate_multiplier,
    weak_candidate: row.model.weak_candidate,
    weak_reason: row.model.weak_reason,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug) && !r.model.weak_candidate).length;
  const weak = board.filter((r) => r.model.weak_candidate).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    weak_size: weak,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd === board[i - 1]!.implied_value_usd) return `rows ${i} and ${i + 1} share implied value ${board[i]!.implied_value_usd}`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.trim().length < 20 || s.trim().length > 600) return `${r.slug} has a farm step of ${s.trim().length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (r.implied_value_usd > 100_000_000_000_000) return `${r.slug} has implied value over the cap`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
