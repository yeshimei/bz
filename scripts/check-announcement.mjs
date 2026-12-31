#!/usr/bin/env node
/* ============================================================
 * bz · 公告发布前校验（scripts/check-announcement.mjs）
 *
 * 读 docs/bzr-data.json 的顶层 `announcement` 字段，按
 * docs/announcement-spec.md 第 1 节与第 4 节做严格校验：
 * 运行时解析层「坏块丢掉」是宽容的，这里发布前必须零瑕疵。
 *
 * 用法：
 *   node scripts/check-announcement.mjs            # 校验 docs/bzr-data.json
 *   node scripts/check-announcement.mjs <file>     # 校验指定 JSON（测试坏数据用）
 *
 * 通过打印一行 OK 并退出 0；不通过逐条打印问题并退出 1。
 * ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_FILE = path.resolve(HERE, '../docs/bzr-data.json');

const PLUGIN_IDS = ['bz', 'bz-reader', 'bz-review', 'bz-bill', 'bz-home', 'bz-sync'];
const TIERS = ['basic', 'pro', 'sponsor'];
const LANGS = ['zh', 'non-zh'];
const ACTIONS = ['settings', 'changelog'];
const BLOCK_TYPES = ['text', 'image', 'link', 'video', 'action'];
const ID_RE = /^[a-z0-9._-]{1,60}$/;
const QQ_GROUP_RE = /^qq-group:\d{5,12}$/;
const MAX_BLOCKS = 8;

function isPlainObj(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function isRealDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (y < 2000 || y > 2100) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function isHttps(raw) {
  if (typeof raw !== 'string' || !raw.trim() || raw.trim().length > 2048) return false;
  try {
    return new URL(raw.trim()).protocol === 'https:';
  } catch {
    return false;
  }
}

function checkL10n(v, label, errors, { requireBoth }) {
  if (!isPlainObj(v)) {
    errors.push(`${label}：必须是 { zh, en } 对象`);
    return;
  }
  const zh = typeof v.zh === 'string' ? v.zh.trim() : '';
  const en = typeof v.en === 'string' ? v.en.trim() : '';
  if (requireBoth) {
    if (!zh) errors.push(`${label}：缺中文（zh）文案`);
    if (!en) errors.push(`${label}：缺英文（en）文案`);
  } else if (!zh && !en) {
    errors.push(`${label}：zh 与 en 至少写一份`);
  }
}

function checkEnumList(v, allowed, label, errors) {
  if (v === undefined) return;
  if (!Array.isArray(v)) {
    errors.push(`${label}：必须是数组`);
    return;
  }
  for (const x of v) {
    if (typeof x !== 'string' || !allowed.includes(x)) {
      errors.push(`${label}：不认识的值 ${JSON.stringify(x)}（只允许 ${allowed.join(' / ')}）`);
    }
  }
}

/** 校验一条公告；返回问题列表（空 = 通过） */
export function checkAnnouncement(a) {
  const errors = [];
  if (!isPlainObj(a)) {
    errors.push('announcement：必须是对象或 null');
    return errors;
  }
  /* id */
  if (typeof a.id !== 'string' || !ID_RE.test(a.id.trim())) {
    errors.push(`id：必填，只能是小写字母、数字与 . _ -，长度 1~60（当前：${JSON.stringify(a.id)}）`);
  }
  /* 时间 */
  for (const key of ['from', 'until']) {
    if (a[key] === undefined) continue;
    if (typeof a[key] !== 'string' || !isRealDate(a[key])) {
      errors.push(`${key}：必须是合法日期 YYYY-MM-DD（当前：${JSON.stringify(a[key])}）`);
    }
  }
  if (typeof a.from === 'string' && typeof a.until === 'string' && isRealDate(a.from) && isRealDate(a.until) && a.from > a.until) {
    errors.push(`from（${a.from}）晚于 until（${a.until}）`);
  }
  /* 定向 */
  checkEnumList(a.plugins, PLUGIN_IDS, 'plugins', errors);
  checkEnumList(a.tiers, TIERS, 'tiers', errors);
  checkEnumList(a.langs, LANGS, 'langs', errors);
  /* 文案 */
  if (a.title !== undefined) checkL10n(a.title, 'title', errors, { requireBoth: true });
  if (a.summary !== undefined) checkL10n(a.summary, 'summary', errors, { requireBoth: true });
  /* 块 */
  if (!Array.isArray(a.blocks)) {
    errors.push('blocks：必须是数组');
  } else {
    if (a.blocks.length < 1 || a.blocks.length > MAX_BLOCKS) {
      errors.push(`blocks：条数必须在 1~${MAX_BLOCKS} 之间（当前 ${a.blocks.length}）`);
    }
    a.blocks.forEach((b, i) => {
      const label = `blocks[${i}]`;
      if (!isPlainObj(b)) {
        errors.push(`${label}：必须是对象`);
        return;
      }
      if (!BLOCK_TYPES.includes(b.type)) {
        errors.push(`${label}.type：不认识 ${JSON.stringify(b.type)}（只允许 ${BLOCK_TYPES.join(' / ')}）`);
        return;
      }
      if (b.type === 'text') {
        checkL10n(b.text, `${label}.text`, errors, { requireBoth: true });
      } else if (b.type === 'image') {
        if (!isHttps(b.src)) errors.push(`${label}.src：必须是 https 链接（当前：${JSON.stringify(b.src)}）`);
      } else if (b.type === 'link') {
        checkL10n(b.text, `${label}.text`, errors, { requireBoth: true });
        const href = typeof b.href === 'string' ? b.href.trim() : '';
        if (!QQ_GROUP_RE.test(href) && !isHttps(b.href)) {
          errors.push(`${label}.href：必须是 https 链接或 qq-group:<5~12 位数字>（当前：${JSON.stringify(b.href)}）`);
        }
      } else if (b.type === 'video') {
        if (!isHttps(b.href)) errors.push(`${label}.href：必须是 https 链接（当前：${JSON.stringify(b.href)}）`);
      } else if (b.type === 'action') {
        if (!ACTIONS.includes(b.action)) {
          errors.push(`${label}.action：只能是 settings 或 changelog（当前：${JSON.stringify(b.action)}）`);
        }
        checkL10n(b.text, `${label}.text`, errors, { requireBoth: true });
      }
    });
  }
  return errors;
}

function main() {
  const file = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_FILE;
  let doc;
  try {
    doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    console.error(`check:announcement · 读不到或解析失败：${file}\n  ${e.message}`);
    process.exit(1);
  }
  const a = isPlainObj(doc) ? doc.announcement : undefined;
  if (a === null || a === undefined) {
    console.log(`OK · check:announcement（${path.basename(file)} 没有公告）`);
    return;
  }
  const errors = checkAnnouncement(a);
  if (errors.length) {
    console.error(`check:announcement · 发现 ${errors.length} 个问题（${file}）：`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log(`OK · check:announcement（${a.id}：${a.blocks.length} 块）`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
