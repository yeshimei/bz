#!/usr/bin/env node
/**
 * i18n 漏键检查（2027-01-02）
 *
 * 扫 src/**.ts 里所有 t('中文…') 调用，和 src/i18n/en/*.ts 合并后的英文包对账。
 * - 只检查含中文的键（选择器、类名、URL 之类不是文案）；
 * - 用 esbuild 现场打包 en.ts 求值，兼容多行文案与对象展开；
 * - 同时校验占位符（{name}）在中文键与英文值中一致。
 * 用法：node scripts/check-i18n.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const CJK = /[\u4e00-\u9fff]/;
const verbose = process.argv.includes('--verbose');

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) {
      if (name === 'i18n' || name === 'vendor' || name === 'node_modules') continue;
      walk(p, out);
    } else if (name.endsWith('.ts') && !name.endsWith('.d.ts')) {
      out.push(p);
    }
  }
  return out;
}

async function loadEn() {
  const enPath = path.join(SRC, 'i18n', 'en.ts');
  const result = await esbuild.build({
    entryPoints: [enPath],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    logLevel: 'silent',
  });
  const code = result.outputFiles[0].text;
  const mod = { exports: {} };
  new Function('module', 'exports', code)(mod, mod.exports);
  return mod.exports.EN || {};
}

function placeholdersOf(text) {
  const out = new Set();
  for (const m of String(text).matchAll(/\{(\w+)\}/g)) out.add(m[1]);
  return [...out].sort();
}

function decodeJsSingle(raw) {
  return raw.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|n|r|t|b|f|v|0|'|"|\\|`)/g, (_all, esc) => {
    switch (esc) {
      case 'n': return '\n';
      case 'r': return '\r';
      case 't': return '\t';
      case 'b': return '\b';
      case 'f': return '\f';
      case 'v': return '\v';
      case '0': return '\0';
      case "'": return "'";
      case '"': return '"';
      case '\\': return '\\';
      case '`': return '`';
      default: {
        if (esc.startsWith('u{')) return String.fromCodePoint(parseInt(esc.slice(2, -1), 16));
        if (esc.startsWith('u')) return String.fromCharCode(parseInt(esc.slice(1), 16));
        if (esc.startsWith('x')) return String.fromCharCode(parseInt(esc.slice(1), 16));
        return esc;
      }
    }
  });
}

const EN = await loadEn();
const keys = new Map();
for (const file of walk(SRC)) {
  const raw = fs.readFileSync(file, 'utf8');
  if (!CJK.test(raw)) continue;
  // t('...') 及其常见别名（translate / i18nT / tr）。避开属性访问 .t( 与标识符尾部。
  const re = /(?<![A-Za-z0-9_$.])(?:t|translate|i18nT|tr)\(\s*'((?:[^'\\\n]|\\.)*)'/g;
  let m;
  while ((m = re.exec(raw))) {
    const key = decodeJsSingle(m[1]);
    if (!CJK.test(key)) continue;
    const lineStart = raw.lastIndexOf('\n', m.index) + 1;
    const before = raw.slice(lineStart, m.index);
    if (/^\s*(\/\/|\*|\/\*)/.test(before)) continue;
    if (!keys.has(key)) keys.set(key, new Set());
    keys.get(key).add(path.relative(ROOT, file));
  }
}

const missing = [...keys.keys()].filter((k) => !Object.prototype.hasOwnProperty.call(EN, k)).sort();
const badVars = [];
for (const k of keys.keys()) {
  if (!Object.prototype.hasOwnProperty.call(EN, k)) continue;
  const a = placeholdersOf(k).join(',');
  const b = placeholdersOf(EN[k]).join(',');
  if (a !== b) badVars.push({ key: k, zh: a || '无', en: b || '无' });
}

if (missing.length || badVars.length) {
  if (missing.length) {
    console.error(`[i18n] ${missing.length} key(s) missing from src/i18n/en/*.ts:`);
    for (const key of missing) {
      const where = [...new Set(keys.get(key))].join(', ');
      console.error(`  - ${JSON.stringify(key)}  (${where})`);
    }
  }
  if (badVars.length) {
    console.error(`[i18n] ${badVars.length} key(s) with placeholder mismatch:`);
    for (const b of badVars) console.error(`  - ${JSON.stringify(b.key)}  zh:{${b.zh}} en:{${b.en}}`);
  }
  process.exit(1);
}
const translated = Object.keys(EN).length;
console.log(`[i18n] ok: ${keys.size} used keys all translated; dictionary has ${translated} entries`);
if (verbose) {
  for (const [k, where] of keys) console.log(`  ${JSON.stringify(k)}  ← ${[...where].join(', ')}`);
}
