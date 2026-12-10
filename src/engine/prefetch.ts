import { buildFish, type FishBuild } from './build';
import { discover, type Discovery } from '../gen/discover';
import { blind, type GenFish } from '../gen/generate';
import type { HabitatId } from '../gen/habitats';
import { habitatsFor, type LifestyleId, type RegionId } from '../gen/morphospace';

export interface PrefetchParams {
  hab: HabitatId;
  novelty: number;
  lifestylePick: LifestyleId | '';
  ornFocus: 'all' | 'horse' | 'show';
}

export interface ReadySpecimen {
  key: string;
  fish: GenFish;
  url: string;
  found?: Discovery;
  build: FishBuild;
  rawMs: number;
}

const MAX_GEN_QUEUE = 3;
const MAX_BLIND_QUEUE = 1;
const randSeed = () => Math.floor(Math.random() * 1e9) + 2;

export function prefetchKey(p: PrefetchParams): string {
  return `${p.hab}|${p.novelty.toFixed(2)}|${p.lifestylePick}|${p.ornFocus}`;
}

function scheduleIdle(fn: () => void, delay = 48): () => void {
  const w = window as unknown as {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  let idleId = 0;
  const tid = window.setTimeout(() => {
    if (w.requestIdleCallback) idleId = w.requestIdleCallback(fn, { timeout: 260 });
    else fn();
  }, delay);
  return () => {
    window.clearTimeout(tid);
    if (idleId && w.cancelIdleCallback) w.cancelIdleCallback(idleId);
  };
}

/**
 * Tiny idle-time pre-builder holding up to 3 fully built unique specimens for the active generator settings
 * and 1 for Surprise me, so clicks swap straight onto the WebGL scene in < 1 ms without stutter or memory bloat.
 */
export class SpecimenPrefetcher {
  private activeKey = '';
  private genQueue: ReadySpecimen[] = [];
  private blindQueue: ReadySpecimen[] = [];
  private cancelTimer: (() => void) | null = null;
  private recentLives: LifestyleId[] = [];
  private recentRegions: RegionId[] = [];
  private params: PrefetchParams | null = null;

  configure(params: PrefetchParams, recentLives: LifestyleId[], recentRegions: RegionId[]) {
    const key = prefetchKey(params);
    this.params = params;
    this.recentLives = recentLives.slice(0, 3);
    this.recentRegions = recentRegions.slice(0, 3);
    if (key !== this.activeKey) {
      this.activeKey = key;
      for (const item of this.genQueue) item.build.dispose();
      this.genQueue.length = 0;
    }
    this.kick(110);
  }

  takeGenerated(params: PrefetchParams): ReadySpecimen | null {
    const key = prefetchKey(params);
    if (key !== this.activeKey || this.genQueue.length === 0) return null;
    const next = this.genQueue.shift()!;
    this.kick(64);
    return next;
  }

  takeBlind(): ReadySpecimen | null {
    if (this.blindQueue.length === 0) return null;
    const next = this.blindQueue.shift()!;
    this.kick(80);
    return next;
  }

  private kick(delay: number) {
    if (this.cancelTimer || !this.params) return;
    if (this.genQueue.length >= MAX_GEN_QUEUE && this.blindQueue.length >= MAX_BLIND_QUEUE) return;
    this.cancelTimer = scheduleIdle(() => {
      this.cancelTimer = null;
      this.step();
    }, delay);
  }

  private step() {
    const p = this.params;
    if (!p) return;
    try {
      if (this.genQueue.length < MAX_GEN_QUEUE) {
        const life = p.lifestylePick || undefined;
        let h = p.hab;
        if (life) {
          const homes = habitatsFor(life);
          if (!homes.includes(h)) h = homes[Math.floor(Math.random() * homes.length)] ?? h;
        }
        const seed = randSeed();
        const t0 = performance.now();
        const made = discover(h, seed, p.novelty, {
          lifestyle: life,
          want: h === 'ornamental' && p.ornFocus !== 'all' ? p.ornFocus : undefined,
          avoidLifestyles: life ? undefined : this.recentLives,
          avoidRegions: this.recentRegions,
        });
        const build = buildFish(made.fish.species, made.fish.seed);
        const rawMs = performance.now() - t0;
        if (made.fish.lifestyle) this.recentLives = [made.fish.lifestyle, ...this.recentLives].slice(0, 3);
        if (made.fish.region) this.recentRegions = [made.fish.region, ...this.recentRegions].slice(0, 3);
        const url = `?hab=${h}&seed=${seed}&nov=${p.novelty.toFixed(2)}&d=1&life=${made.fish.lifestyle ?? ''}&rg=${made.fish.region ?? ''}`;
        this.genQueue.push({ key: made.fish.key, fish: made.fish, url, found: made, build, rawMs });
      } else if (this.blindQueue.length < MAX_BLIND_QUEUE) {
        const seed = randSeed();
        const t0 = performance.now();
        const f = blind(seed);
        const build = buildFish(f.species, f.seed);
        const rawMs = performance.now() - t0;
        this.blindQueue.push({ key: f.key, fish: f, url: `?blind=${seed}`, build, rawMs });
      }
    } catch {
      /* ignore speculative build error; live click path handles & logs normally */
    }
    this.kick(72);
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelTimer = null;
    for (const item of this.genQueue) item.build.dispose();
    for (const item of this.blindQueue) item.build.dispose();
    this.genQueue.length = 0;
    this.blindQueue.length = 0;
    this.params = null;
  }
}
