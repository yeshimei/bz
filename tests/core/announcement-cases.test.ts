// @vitest-environment node
/* ============================================================
 * 公告统一规格 · 共用对照用例（bz 主插件）
 *
 * 用例来源：docs/announcement-cases.json（原样复制到 tests/fixtures/）。
 * 驱动本仓库的 parseBzrAnnouncement + resolveAnnouncement，逐条比对期望；
 * 六插件跑的是同一份文件，结果必须一致。
 * ============================================================ */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  parseBzrAnnouncement,
  resolveAnnouncement,
  type AnnouncementContext,
} from '../../src/core/bzr-data';

interface CaseBlock {
  type: string;
  text?: string;
  src?: string;
  href?: string;
  action?: string;
}
interface Expect {
  parsed: boolean;
  show: boolean;
  id?: string;
  lang?: 'zh' | 'en';
  title?: string | null;
  summary?: string | null;
  blocks?: CaseBlock[];
}
interface Case {
  name: string;
  now: string;
  plugin: string;
  tier: AnnouncementContext['tier'];
  locale: string;
  announcement: unknown;
  expect: Expect;
}

const DOC = JSON.parse(
  readFileSync(fileURLToPath(new URL('../fixtures/announcement-cases.json', import.meta.url)), 'utf8'),
) as { cases: Case[] };

describe('公告共用对照用例', () => {
  it('用例文件齐全（63 条）', () => {
    expect(DOC.cases.length).toBe(63);
  });

  for (const c of DOC.cases) {
    it(c.name, () => {
      const parsed = parseBzrAnnouncement(c.announcement);
      let got: Expect;
      if (!parsed) {
        got = { parsed: false, show: false };
      } else {
        const res = resolveAnnouncement(parsed, {
          now: new Date(c.now),
          plugin: c.plugin,
          tier: c.tier,
          locale: c.locale,
        });
        got = res ? { parsed: true, show: true, ...res } : { parsed: true, show: false };
      }
      expect(got).toEqual(c.expect);
    });
  }
});
