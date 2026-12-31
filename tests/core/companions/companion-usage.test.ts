// @vitest-environment jsdom
/**
 * 配套插件快照（core/companions/companion-usage）到期判档：
 * bill / home 的授权记录带 exp 时，过期一律按 basic 算（与 reader / review 口径对齐，
 * 判「当前有效」而不是「有没有码」）。
 */
import { describe, it, expect } from 'vitest';
import { probeCompanions } from '../../../src/core/companions/companion-usage';

const DAY = 86_400_000;
const NOW = Date.now();
const PAST = NOW - 10 * DAY;
const FUTURE = NOW + 300 * DAY;

/** 造一枚结构合法（不验签）的激活码：前缀.三段 base64url payload.签名 */
function codeOf(prefix: string, payload: Record<string, unknown>): string {
  const b64 = Buffer.from(JSON.stringify({ v: 1, ...payload }), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${prefix}.${b64}.sig`;
}

function appWith(files: Record<string, string>, enabled: string[]) {
  return {
    vault: {
      configDir: '.obsidian',
      adapter: {
        read: async (p: string) => {
          const v = files[p];
          if (v === undefined) throw new Error('ENOENT ' + p);
          return v;
        },
        exists: async (p: string) => Object.keys(files).some((k) => k === p || k.startsWith(p.replace(/\/+$/, '') + '/')),
      },
    },
    plugins: {
      enabledPlugins: new Set(['bz', ...enabled]),
      plugins: {},
      manifests: {},
    },
  } as any;
}

const dir = '.obsidian/plugins/';
const billManifest = JSON.stringify({ id: 'bz-bill', version: '1.3.1' });
const homeManifest = JSON.stringify({ id: 'bz-home', version: '0.3.1' });

describe('probeCompanions：bill / home 授权过期判 basic', () => {
  it('bill：过期高级码 → basic；在期赞助人码 → patron；在期普通码 → paid', async () => {
    const expired = appWith(
      {
        [`${dir}bz-bill/manifest.json`]: billManifest,
        [`${dir}bz-bill/data.json`]: JSON.stringify({ licenseKey: codeOf('BZB1', { id: 'b1', pat: 1, patron: false, exp: PAST }) }),
      },
      ['bz-bill'],
    );
    await expect(probeCompanions(expired)).resolves.toMatchObject({ bill: { state: 'idle', tier: 'basic' } });

    const patron = appWith(
      {
        [`${dir}bz-bill/manifest.json`]: billManifest,
        [`${dir}bz-bill/data.json`]: JSON.stringify({ licenseKey: codeOf('BZB1', { id: 'b2', patron: true, exp: FUTURE }) }),
      },
      ['bz-bill'],
    );
    await expect(probeCompanions(patron)).resolves.toMatchObject({ bill: { state: 'idle', tier: 'patron' } });

    const paid = appWith(
      {
        [`${dir}bz-bill/manifest.json`]: billManifest,
        [`${dir}bz-bill/data.json`]: JSON.stringify({ licenseKey: codeOf('BZB1', { id: 'b3', patron: false, exp: FUTURE }) }),
      },
      ['bz-bill'],
    );
    await expect(probeCompanions(paid)).resolves.toMatchObject({ bill: { state: 'idle', tier: 'paid' } });
  });

  it('home：过期赞助人 → basic；在期赞助人 → patron；在期普通 → paid；无激活记录 → basic', async () => {
    const expired = appWith(
      {
        [`${dir}bz-home/manifest.json`]: homeManifest,
        [`${dir}bz-home/data.json`]: JSON.stringify({ activation: { kind: 'patron', id: 'h1', exp: PAST, at: PAST } }),
      },
      ['bz-home'],
    );
    await expect(probeCompanions(expired)).resolves.toMatchObject({ home: { state: 'idle', tier: 'basic' } });

    const patron = appWith(
      {
        [`${dir}bz-home/manifest.json`]: homeManifest,
        [`${dir}bz-home/data.json`]: JSON.stringify({ activation: { kind: 'patron', id: 'h2', exp: FUTURE, at: NOW } }),
      },
      ['bz-home'],
    );
    await expect(probeCompanions(patron)).resolves.toMatchObject({ home: { state: 'idle', tier: 'patron' } });

    const paid = appWith(
      {
        [`${dir}bz-home/manifest.json`]: homeManifest,
        [`${dir}bz-home/data.json`]: JSON.stringify({ activation: { kind: 'paid', id: 'h3', exp: FUTURE, at: NOW } }),
      },
      ['bz-home'],
    );
    await expect(probeCompanions(paid)).resolves.toMatchObject({ home: { state: 'idle', tier: 'paid' } });

    const none = appWith({ [`${dir}bz-home/manifest.json`]: homeManifest, [`${dir}bz-home/data.json`]: '{}' }, ['bz-home']);
    await expect(probeCompanions(none)).resolves.toMatchObject({ home: { state: 'idle', tier: 'basic' } });
  });
});
