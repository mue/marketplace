import { describe, it, expect } from 'bun:test';
import { readFileSync, writeFileSync } from 'node:fs';

import { pathExists, readJSON, writeJSON } from '@/utils.js';
import { rejectionOf, useTempDir } from '../helpers.js';

useTempDir();

describe('readJSON / writeJSON', () => {
  it('should write compact JSON with a trailing newline by default', async () => {
    await writeJSON('out.json', { a: 1, b: [2] });

    expect(readFileSync('out.json', 'utf8')).toBe('{"a":1,"b":[2]}\n');
  });

  it('should indent when spaces are given', async () => {
    await writeJSON('out.json', { a: 1 }, 2);

    expect(readFileSync('out.json', 'utf8')).toBe('{\n  "a": 1\n}\n');
  });

  it('should read back what it wrote', async () => {
    await writeJSON('round.json', { nested: { ok: true } });

    expect(await readJSON('round.json')).toEqual({ nested: { ok: true } });
  });

  it('should reject on invalid JSON or a missing file', async () => {
    writeFileSync('bad.json', '{ nope');

    expect(await rejectionOf(readJSON('bad.json'))).toContain('JSON');
    expect(await rejectionOf(readJSON('missing.json'))).toContain('ENOENT');
  });
});

describe('pathExists', () => {
  it('should report whether a path exists', async () => {
    writeFileSync('here.txt', '');

    expect(await pathExists('here.txt')).toBe(true);
    expect(await pathExists('gone.txt')).toBe(false);
  });
});
