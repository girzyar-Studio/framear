// Regression gate: compares fresh benchmark scores with the stored baseline.
// Scores come from tools/phase0/score.py (--json); metric meanings: docs/testing/metrics.md.

export type Metrics = Record<string, number | null>;
export type Scores = Record<string, Record<string, Metrics>>; // clip -> engine -> metrics

// How much worse a metric may get before the gate fails. Repeated runs on one PC gave identical
// scores; the tolerances leave room for other PCs and Chrome versions (apps/bench/README.md).
export const RULES: { metric: string; worse: 'lower' | 'higher'; abs: number; rel: number }[] = [
  { metric: 'tracked', worse: 'lower', abs: 0.02, rel: 0 },
  { metric: 'accurate', worse: 'lower', abs: 0.02, rel: 0 },
  { metric: 'err_mean_px', worse: 'higher', abs: 0.2, rel: 0.15 },
  { metric: 'jitter_px', worse: 'higher', abs: 0.05, rel: 0.15 },
  { metric: 'losses', worse: 'higher', abs: 1, rel: 0.25 },
  { metric: 'shake_px', worse: 'higher', abs: 0.1, rel: 0.15 }, // real clips only
];

/** Every metric that got worse than the baseline allows. Empty list = pass. */
export function regressions(baseline: Scores, current: Scores): string[] {
  const out: string[] = [];
  for (const [clip, engines] of Object.entries(baseline)) {
    for (const [engine, base] of Object.entries(engines)) {
      const now = current[clip]?.[engine];
      if (!now) { out.push(`${clip} / ${engine}: no result`); continue; }
      for (const r of RULES) {
        const b = base[r.metric], c = now[r.metric];
        if (b == null) continue; // not measurable in the baseline (e.g. target never tracked)
        const allowed = Math.max(r.abs, Math.abs(b) * r.rel);
        const bad = c == null || (r.worse === 'lower' ? c < b - allowed : c > b + allowed);
        if (bad) out.push(`${clip} / ${engine}: ${r.metric} ${fmt(b)} -> ${fmt(c)} (allowed ${r.worse === 'lower' ? '-' : '+'}${fmt(allowed)})`);
      }
    }
  }
  return out;
}

const fmt = (v: number | null | undefined) => (v == null ? 'none' : +v.toFixed(3));
