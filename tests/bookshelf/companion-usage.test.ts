// @vitest-environment node
/**
 * 配套插件探针（2026-12-17）：四个插件凑一份，带出激活码的详细事实，但不带码原文。
 */
import { describe, expect, it } from 'vitest';
import { probeCompanions } from '../../src/bookshelf/companion-usage';
import { MockVault, mockAppWithVault } from '../mock-vault';

function code(payload: Record<string, unknown>, prefix: string): string {
  const b64 = Buffer.from(JSON.stringify(payload), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${prefix}.${b64}.c2ln`;
}

function fullApp(): any {
  const vault = new MockVault();
  const files: Record<string, unknown> = {
    '.obsidian/plugins/bz-reader/manifest.json': { id: 'bz-reader', version: '1.9.0' },
    '.obsidian/plugins/bz-review/manifest.json': { id: 'bz-review', version: '1.3.0' },
    '.obsidian/plugins/bz-bill/manifest.json': { id: 'bz-bill', version: '1.3.0' },
    '.obsidian/plugins/bz-home/manifest.json': { id: 'bz-home', version: '0.2.1' },
    '.obsidian/plugins/bz-reader/data.json': {
      entitlement: {
        license: code({ v: 2, id: 'BZR-X1', plan: 'year', exp: 4102444800000 }, 'BZR2'),
        checkedTs: 1700000000000,
        revoked: false,
        tierReason: 'ok',
      },
    },
    '.obsidian/plugins/bz-review/data.json': {
      licenseKey: code({ v: 2, id: 'BZP-1', plan: 'lifetime' }, 'BZP2'),
      licenseRevoked: false,
      licenseTierReason: 'ok',
    },
    '.obsidian/plugins/bz-bill/data.json': {
      licenseKey: code({ v: 2, id: 'BZB-1', plan: 'lifetime' }, 'BZB2'),
      licenseActivatedAt: 111,
    },
    '.obsidian/plugins/bz-home/data.json': {
      activation: { v: 2, code: 'stored', kind: 'patron', at: 222, id: 'HOME-1' },
    },
  };
  for (const [p, v] of Object.entries(files)) vault.files.set(p, JSON.stringify(v));
  const app = mockAppWithVault(vault) as any;
  app.plugins = {
    manifests: {
      'bz-reader': { dir: '.obsidian/plugins/bz-reader', version: '1.9.0' },
      'bz-review': { dir: '.obsidian/plugins/bz-review', version: '1.3.0' },
      'bz-bill': { dir: '.obsidian/plugins/bz-bill', version: '1.3.0' },
      'bz-home': { dir: '.obsidian/plugins/bz-home', version: '0.2.1' },
    },
    enabledPlugins: new Set(['bz-reader', 'bz-review', 'bz-bill', 'bz-home']),
  };
  return app;
}

describe('companion-usage · 四个配套插件', () => {
  it('四家都在，读出状态、版本、档位与激活码事实', async () => {
    const m = await probeCompanions(fullApp());
    expect(Object.keys(m).sort()).toEqual(['bill', 'home', 'reader', 'review']);
    expect(m.reader?.state).toBe('idle');
    expect(m.reader?.version).toBe('1.9.0');
    expect(m.reader?.tier).toBe('paid');
    expect(m.reader?.license).toMatchObject({ id: 'BZR-X1', plan: 'year', checkedAt: 1700000000000 });
    expect(m.review?.license).toMatchObject({ id: 'BZP-1', plan: 'lifetime' });
    expect(m.bill?.license).toMatchObject({ id: 'BZB-1', activatedAt: 111 });
    expect(m.home?.tier).toBe('patron');
    expect(m.home?.license).toMatchObject({ id: 'HOME-1', plan: 'patron', activatedAt: 222 });
  });

  it('只带码号与标量事实，绝不带码原文', async () => {
    const json = JSON.stringify(await probeCompanions(fullApp()));
    expect(json).not.toContain('.c2ln');
    expect(json).not.toContain('c2ln');
    expect(json).toContain('BZR-X1');
  });

  it('没装的三家仍然有一格 state=none（没装也是要看的统计）', async () => {
    const app = mockAppWithVault(new MockVault()) as any;
    app.plugins = { manifests: {}, enabledPlugins: new Set() };
    const m = await probeCompanions(app);
    expect(m.reader?.state).toBe('none');
    expect(m.review?.state).toBe('none');
    expect(m.bill?.state).toBe('none');
    expect(m.home?.state).toBe('none');
    expect(m.reader?.license).toBeUndefined();
  });
});
