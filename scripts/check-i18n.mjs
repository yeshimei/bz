#!/usr/bin/env node
/**
 * i18n 门禁（2027-01-02，2027-01-02 加严）
 *
 * 1. 扫 src/**.ts 里所有 t('中文…') / t("中文…") 调用，和 src/i18n/en/*.ts 合并后的英文包对账：
 *    - 只检查含中文的键（选择器、类名、URL 之类不是文案）；
 *    - 用 esbuild 现场打包 en.ts 求值，兼容多行文案与对象展开；
 *    - 同时校验占位符（{name}）在中文键与英文值中一致。
 * 2. 跨域词典（src/i18n/en/*.ts 各域文件）校验：
 *    - 同一键在不同域里译文不一致 → 报错（en.ts 是展开合并，后写会静默覆盖前写，串域错词）；
 *    - 同文件里同一个键写两遍 → 报错；
 *    - 同键同值的重复条目允许（共用词），只计数。
 * 3. esbuild.config.mjs 构建前会调用本脚本；也可 `npm run check:i18n` 单独跑。
 * 用法：node scripts/check-i18n.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const EN_DIR = path.join(SRC, 'i18n', 'en');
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

function evalBundle(result) {
  const mod = { exports: {} };
  new Function('module', 'exports', result.outputFiles[0].text)(mod, mod.exports);
  return mod.exports;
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
  return evalBundle(result).EN || {};
}

/** 各域词典单独求值（不合并），用于查跨域同键冲突 / 同文件重复键 */
async function loadParts() {
  const files = fs.readdirSync(EN_DIR).filter((f) => f.endsWith('.ts')).sort();
  const names = new Map();
  for (const f of files) {
    const raw = fs.readFileSync(path.join(EN_DIR, f), 'utf8');
    const m = raw.match(/export const (\w+)/);
    if (!m) throw new Error(`[i18n] ${f} 没有导出常量`);
    names.set(f, m[1]);
  }
  const code =
    [...names].map(([f, n]) => `import { ${n} } from './src/i18n/en/${f}';`).join('\n') +
    `\nexport const PARTS = { ${[...names].map(([f, n]) => `'${f}': ${n}`).join(', ')} };\n`;
  const result = await esbuild.build({
    stdin: { contents: code, resolveDir: ROOT, loader: 'ts' },
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    logLevel: 'silent',
  });
  return { parts: evalBundle(result).PARTS || {}, files };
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

/** 同文件内同一个键写两遍（对象字面量后者覆盖前者，且编译器不报） */
function sameFileDuplicates(files) {
  const dups = [];
  for (const f of files) {
    const raw = fs.readFileSync(path.join(EN_DIR, f), 'utf8');
    const re = /^\s*(['"])((?:\\.|(?!\1).)*)\1\s*:/gm;
    const seen = new Set();
    let m;
    while ((m = re.exec(raw))) {
      const key = decodeJsSingle(m[2]);
      if (seen.has(key)) dups.push({ file: f, key });
      seen.add(key);
    }
  }
  return dups;
}

const EN = await loadEn();
const { parts, files } = await loadParts();

// ── 跨域同键：译文必须一致（不一致 = 合并时静默覆盖 → 串域错词）
const byKey = new Map();
for (const [file, obj] of Object.entries(parts)) {
  for (const [k, v] of Object.entries(obj)) {
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push([file, v]);
  }
}
const conflicts = [];
let sharedSame = 0;
for (const [k, arr] of byKey) {
  if (arr.length < 2) continue;
  const vals = new Set(arr.map(([, v]) => v));
  if (vals.size > 1) conflicts.push({ key: k, arr });
  else sharedSame += 1;
}
const sameFileDups = sameFileDuplicates(files);

const keys = new Map();
let dynamic = 0;
for (const file of walk(SRC)) {
  const raw = fs.readFileSync(file, 'utf8');
  if (!CJK.test(raw)) continue;
  // t('...') / t("...") 及其常见别名（translate / i18nT / tr）。避开属性访问 .t( 与标识符尾部。
  const re = /(?<![A-Za-z0-9_$.])(?:t|translate|i18nT|tr)\(\s*(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)")/g;
  let m;
  while ((m = re.exec(raw))) {
    const key = decodeJsSingle(m[1] ?? m[2]);
    if (!CJK.test(key)) continue;
    const lineStart = raw.lastIndexOf('\n', m.index) + 1;
    const before = raw.slice(lineStart, m.index);
    if (/^\s*(\/\/|\*|\/\*)/.test(before)) continue;
    if (!keys.has(key)) keys.set(key, new Set());
    keys.get(key).add(path.relative(ROOT, file));
  }
  // 动态键（t(变量)）：静态扫描不到，单独计数给人看
  const dyn = /(?<![A-Za-z0-9_$.])(?:t|translate|i18nT|tr)\(\s*[A-Za-z_$]/g;
  while ((m = dyn.exec(raw))) {
    const lineStart = raw.lastIndexOf('\n', m.index) + 1;
    const before = raw.slice(lineStart, m.index);
    if (/^\s*(\/\/|\*|\/\*)/.test(before)) continue;
    dynamic += 1;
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

let failed = false;
if (missing.length) {
  failed = true;
  console.error(`[i18n] ${missing.length} key(s) missing from src/i18n/en/*.ts:`);
  for (const key of missing) {
    const where = [...new Set(keys.get(key))].join(', ');
    console.error(`  - ${JSON.stringify(key)}  (${where})`);
  }
}
if (badVars.length) {
  failed = true;
  console.error(`[i18n] ${badVars.length} key(s) with placeholder mismatch:`);
  for (const b of badVars) console.error(`  - ${JSON.stringify(b.key)}  zh:{${b.zh}} en:{${b.en}}`);
}
if (conflicts.length) {
  failed = true;
  console.error(`[i18n] ${conflicts.length} key(s) with conflicting translations across src/i18n/en/*.ts:`);
  for (const c of conflicts) {
    console.error(`  - ${JSON.stringify(c.key)}  ${c.arr.map(([f, v]) => `${f}: ${JSON.stringify(v)}`).join(' | ')}`);
  }
}
if (sameFileDups.length) {
  failed = true;
  console.error(`[i18n] ${sameFileDups.length} duplicate key(s) inside one dictionary file:`);
  for (const d of sameFileDups) console.error(`  - ${JSON.stringify(d.key)}  (${d.file})`);
}
if (failed) process.exit(1);

const translated = Object.keys(EN).length;
console.log(
  `[i18n] ok: ${keys.size} used keys all translated; dictionary has ${translated} entries` +
    ` (${sharedSame} shared same-value keys, ${dynamic} dynamic t(var) calls not statically checked)`,
);
if (verbose) {
  for (const [k, where] of keys) console.log(`  ${JSON.stringify(k)}  ← ${[...where].join(', ')}`);
}
