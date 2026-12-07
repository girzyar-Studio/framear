import { describe, expect, it } from 'vitest';
import { regressions, type Scores } from './gate';

const base: Scores = {
  slow: { e: { tracked: 1, accurate: 0.98, err_mean_px: 1.0, jitter_px: 0.3 } },
  low_texture: { e: { tracked: 0, accurate: 0, err_mean_px: null, jitter_px: null } },
};

describe('regression gate', () => {
  it('passes identical scores and small noise', () => {
    expect(regressions(base, base)).toEqual([]);
    const noisy: Scores = { ...base, slow: { e: { tracked: 0.99, accurate: 0.965, err_mean_px: 1.15, jitter_px: 0.34 } } };
    expect(regressions(base, noisy)).toEqual([]);
  });

  it('fails each kind of real regression', () => {
    const worse: Scores = { ...base, slow: { e: { tracked: 0.9, accurate: 0.4, err_mean_px: 12, jitter_px: 0.5 } } };
    expect(regressions(base, worse).map((r) => r.split(':')[1].trim().split(' ')[0])).toEqual(['tracked', 'accurate', 'err_mean_px', 'jitter_px']);
  });

  it('fails a missing result or a metric that became unmeasurable', () => {
    expect(regressions(base, { low_texture: base.low_texture })).toEqual(['slow / e: no result']);
    const lost: Scores = { ...base, slow: { e: { ...base.slow.e, err_mean_px: null } } };
    expect(regressions(base, lost)).toHaveLength(1);
  });

  it('ignores metrics the baseline could not measure, and improvements', () => {
    const better: Scores = { slow: { e: { tracked: 1, accurate: 1, err_mean_px: 0.5, jitter_px: 0.1 } }, low_texture: { e: { tracked: 0.5, accurate: 0.5, err_mean_px: 3, jitter_px: 9 } } };
    expect(regressions(base, better)).toEqual([]);
  });
});
