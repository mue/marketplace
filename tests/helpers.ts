import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import sharp from 'sharp';

import { afterAll, beforeAll, spyOn } from 'bun:test';

import type { SimpleGit } from 'simple-git';

export function makePng(rgb: [number, number, number] = [200, 40, 40]): Promise<Buffer> {
  return sharp({
    create: { width: 8, height: 8, channels: 3, background: { r: rgb[0], g: rgb[1], b: rgb[2] } },
  })
    .png()
    .toBuffer();
}

export function fakeGit(dates: Record<string, string[]>): SimpleGit {
  return {
    log: async ({ file }: { file: string }) => {
      const all = (dates[file] ?? []).map((date) => ({ date }));
      if (all.length === 0) throw new Error(`no history for ${file}`);

      return { all, latest: all[0], total: all.length };
    },
  } as unknown as SimpleGit;
}

export function useTempDir(): { dir: string } {
  const state = { dir: '' };
  const original = process.cwd();

  beforeAll(() => {
    state.dir = mkdtempSync(path.join(tmpdir(), 'mue-marketplace-'));
    process.chdir(state.dir);
  });

  afterAll(() => {
    process.chdir(original);
    rmSync(state.dir, { recursive: true, force: true });
  });

  return state;
}

export function trapExit() {
  return spyOn(process, 'exit').mockImplementation(((code?: number) => {
    throw new Error(`process.exit(${code})`);
  }) as never);
}

export function silenceConsole() {
  spyOn(console, 'log').mockImplementation(() => {});
  spyOn(console, 'warn').mockImplementation(() => {});
  spyOn(console, 'error').mockImplementation(() => {});
}

export async function rejectionOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }

  throw new Error('Expected the promise to reject');
}

export function mockFetch(handler: (url: string) => Response | Promise<Response>) {
  return spyOn(globalThis, 'fetch').mockImplementation((async (input: string | URL | Request) =>
    handler(input instanceof Request ? input.url : input.toString())) as typeof fetch);
}

export function countingLimiter() {
  const limiter = <T>(fn: () => Promise<T>) => {
    limiter.calls++;
    return fn();
  };

  limiter.calls = 0;
  return limiter;
}
