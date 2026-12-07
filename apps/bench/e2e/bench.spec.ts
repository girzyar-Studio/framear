// Not type-checked (tsconfig exclude): Node types (@types/node) push a Vite file past Windows' 260-char path limit in this checkout.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test, type Page, type PlaywrightWorkerArgs } from '@playwright/test';
import { regressions, type Scores } from '../src/gate';

// Options (environment variables, all optional):
//   BENCH_ENGINES  comma list (default 8thwall,mindar-default — the engine we ship and its fallback)
//   BENCH_CLIPS    comma list of clip folders (default: all)
//   BENCH_UPDATE=1 store these scores as the new baseline instead of checking against it
const ROOT = process.cwd(); // the script runs from the repo root
const SCORER = join(ROOT, 'tools/phase0/score.py');
const list = (v: string | undefined) => v?.split(',').map((s) => s.trim()).filter(Boolean);
const ENGINES = list(process.env.BENCH_ENGINES) ?? ['8thwall', 'mindar-default'];

const SYNTHETIC = resolve('tools/phase0/out'); // exact answers known (gt.json)
const REAL = resolve('apps/bench/clips');      // phone recordings (clip.json), from bench:import
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Mobile Safari/537.36';
const clipsIn = (dir: string, marker: string) =>
  existsSync(dir) ? readdirSync(dir).filter((d) => existsSync(join(dir, d, marker))).sort() : [];

test('synthetic clips: tracking quality has not regressed', async ({ playwright }) => {
  expect(existsSync(SCORER), 'run from the repo root: corepack pnpm bench').toBe(true);
  if (!existsSync(SYNTHETIC)) {
    console.log('Generating the synthetic dataset (~1 min)…');
    execFileSync('python', ['tools/phase0/synth.py', '--seed', '7', '--out', SYNTHETIC], { stdio: 'inherit' });
  }
  await bench(playwright, SYNTHETIC, 'gt.json', 'docs/testing/bench-baseline.json');
});

test('real phone clips: tracking quality has not regressed', async ({ playwright }) => {
  test.skip(clipsIn(REAL, 'clip.json').length === 0, 'no clips imported (corepack pnpm bench:import VIDEO PHOTO)');
  await bench(playwright, REAL, 'clip.json', 'docs/testing/bench-baseline-real.json');
});

async function bench(playwright: PlaywrightWorkerArgs['playwright'], dir: string, marker: string, baselineFile: string) {
  const available = clipsIn(dir, marker);
  const clips = (list(process.env.BENCH_CLIPS) ?? available).filter((c) => available.includes(c));
  test.skip(clips.length === 0, `none of BENCH_CLIPS is in ${dir}`);

  // A fresh Chrome per run, flags as in Phase 0 (no throttling of a page nobody looks at).
  const browser = await playwright.chromium.launch({
    channel: 'chrome',
    args: ['--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
  });
  const errors: string[] = [];
  let page: Page | undefined, pagePortrait: boolean | undefined;

  const preds: Record<string, Record<string, unknown>> = {};
  for (const clip of clips) {
    const ref = JSON.parse(readFileSync(join(dir, clip, marker), 'utf8'));
    const meta = marker === 'gt.json' ? { frames: ref.frames.length, fps: ref.fps } : ref;
    const portrait = (meta.height ?? 480) > (meta.width ?? 640);
    if (!page || portrait !== pagePortrait) {
      // 8th Wall reads frame orientation from the screen: portrait frames on a desktop (landscape) screen
      // track badly (measured 14–73 % instead of 97 %). Portrait clips run as a portrait Android phone.
      await page?.close();
      page = await browser.newPage(portrait ? { viewport: { width: 480, height: 640 }, screen: { width: 480, height: 640 }, isMobile: true, hasTouch: true, userAgent: ANDROID_UA } : {});
      pagePortrait = portrait;
      page.on('pageerror', (e) => errors.push(e.message));
      // Without MindAR (which still loads from jsDelivr) the run is offline: proves the shipped tracker needs no CDN.
      if (!ENGINES.some((e) => e.startsWith('mindar'))) await page.route(/^https?:\/\/(?!localhost[:/])/, (r) => r.abort());
      await page.goto('/');
      await page.waitForFunction(() => 'benchClip' in window, null, { timeout: 30_000 }); // fails fast if the page script broke
    }
    const url = `/@fs/${join(dir, clip).replaceAll('\\', '/')}/`;
    const t0 = Date.now();
    preds[clip] = await page.evaluate(
      ([c, u, m, e]) => (window as unknown as { benchClip: (...a: unknown[]) => Promise<Record<string, unknown>> }).benchClip(c, u, m, e),
      [clip, url, meta, ENGINES] as const,
    );
    console.log(`${clip}: ${ENGINES.join(', ')} done in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  await browser.close();
  expect(errors, 'page errors').toEqual([]);
  // Written after the run: pred-<engine>.json next to the clip, as in Phase 0.
  for (const [clip, byEngine] of Object.entries(preds))
    for (const [engine, pred] of Object.entries(byEngine)) writeFileSync(join(dir, clip, `pred-${engine}.json`), JSON.stringify(pred));

  const all: Scores = JSON.parse(execFileSync('python', [SCORER, '--json', dir], { encoding: 'utf8' }));
  const scores: Scores = Object.fromEntries(clips.map((c) => [c, Object.fromEntries(ENGINES.map((e) => [e, all[c][e]]))]));
  console.log(summary(scores));

  const file = join(ROOT, baselineFile);
  if (process.env.BENCH_UPDATE) {
    // Merge, so updating some clips/engines keeps the rest of the baseline.
    const merged: Scores = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
    for (const [c, es] of Object.entries(scores)) merged[c] = { ...merged[c], ...es };
    writeFileSync(file, JSON.stringify(round(merged), null, 1) + '\n');
    console.log(`Baseline written: ${baselineFile}`);
    return;
  }
  expect(existsSync(file), `no baseline yet: run once with BENCH_UPDATE=1 to store ${baselineFile}`).toBe(true);
  // Only what this run measured is compared (a run with fewer clips/engines checks just those).
  const stored: Scores = JSON.parse(readFileSync(file, 'utf8'));
  const baseline: Scores = Object.fromEntries(clips.filter((c) => stored[c]).map((c) =>
    [c, Object.fromEntries(ENGINES.filter((e) => stored[c][e]).map((e) => [e, stored[c][e]]))]));
  const bad = regressions(baseline, scores);
  expect(bad, `tracking got worse than ${baselineFile}:\n${bad.join('\n')}`).toEqual([]);
}

const SHOWN = ['tracked', 'accurate', 'err_mean_px', 'jitter_px', 'losses', 't_first_ms', 'shake_px', 'ms_mean'];
const summary = (s: Scores) => Object.entries(s).flatMap(([c, es]) => Object.entries(es).map(([e, m]) =>
  `${c} / ${e}: ` + SHOWN.filter((k) => k in m).map((k) => `${k} ${m[k] == null ? '-' : +(m[k] as number).toFixed(2)}`).join(', '))).join('\n');

const round = (s: Scores): Scores => JSON.parse(JSON.stringify(s, (_, v) => (typeof v === 'number' ? +v.toFixed(4) : v)));
