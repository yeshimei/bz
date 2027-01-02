#!/usr/bin/env node
/**
 * i18n 覆盖审计（2027-01-02）
 *
 * 用 TypeScript AST 找「没走 t()/tn() 的中文字符串字面量 / 模板串」——即英文界面下
 * 可能漏翻的候选。只是候选清单：数据字典、用户内容模板、注释、changelog 正文等
 * 属于合法不译，需人工判断。
 *
 * 用法：
 *   node scripts/i18n-audit.mjs                     # 全仓汇总 + 每文件计数 Top
 *   node scripts/i18n-audit.mjs src/diary src/memo # 只看指定路径
 *   node scripts/i18n-audit.mjs src/diary --list  # 逐条列出（file:line 文案）
 *   node scripts/i18n-audit.mjs --json
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const ts = require(path.join(ROOT, 'node_modules/typescript'));

const args = process.argv.slice(2);
const list = args.includes('--list');
const json = args.includes('--json');
const targets = args.filter((a) => !a.startsWith('--'));
const roots = targets.length ? targets.map((p) => path.resolve(ROOT, p)) : [path.join(ROOT, 'src')];
const CJK = /[\u4e00-\u9fff]/;

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  const st = fs.statSync(dir);
  if (st.isFile()) {
    if (/\.(ts|tsx)$/.test(dir) && !dir.endsWith('.d.ts')) out.push(dir);
    return out;
  }
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const s = fs.statSync(p);
    if (s.isDirectory()) {
      if (name === 'i18n' || name === 'vendor' || name === 'node_modules') continue;
      walk(p, out);
    } else if (name.endsWith('.ts') && !name.endsWith('.d.ts')) {
      out.push(p);
    }
  }
  return out;
}

function insideI18nCall(node) {
  let p = node.parent;
  let prev = node;
  while (p) {
    if (ts.isCallExpression(p)) {
      const e = p.expression;
      const name = ts.isIdentifier(e) ? e.text : ts.isPropertyAccessExpression(e) ? e.name.text : '';
      if (['t', 'tn', 'translate', 'tr'].includes(name) || /^t[A-Z]/.test(name)) {
        // 必须直接位于参数表达式内（不穿过箭头函数/函数体）
        let q = prev;
        while (q && q !== p) {
          if (ts.isFunctionLike(q)) break;
          q = q.parent;
        }
        if (q === p) return true;
      }
    }
    prev = p;
    p = p.parent;
  }
  return false;
}

function isTypeOrImport(node) {
  let cur = node.parent;
  while (cur) {
    if (ts.isImportDeclaration(cur) || ts.isExportDeclaration(cur) || ts.isImportTypeNode(cur)) return true;
    if (ts.isTypeNode(cur)) return true;
    cur = cur.parent;
  }
  return false;
}

function isDeclName(node) {
  const p = node.parent;
  if (!p) return false;
  return (
    (ts.isPropertyAssignment(p) && p.name === node) ||
    (ts.isPropertySignature(p) && p.name === node) ||
    (ts.isEnumMember(p) && p.name === node) ||
    (ts.isVariableDeclaration(p) && p.name === node) ||
    (ts.isParameter(p) && p.name === node) ||
    (ts.isPropertyDeclaration(p) && p.name === node)
  );
}

function kindOf(node) {
  let cur = node.parent;
  for (let i = 0; i < 5 && cur; i += 1) {
    if (ts.isCallExpression(cur) || ts.isNewExpression(cur)) {
      const e = cur.expression;
      return ts.isIdentifier(e) ? e.text : ts.isPropertyAccessExpression(e) ? e.name.text : 'call';
    }
    if (ts.isBinaryExpression(cur) && cur.operatorToken.kind === ts.SyntaxKind.EqualsToken) return 'assign';
    if (ts.isJsxElement?.(cur) || ts.isJsxSelfClosingElement?.(cur) || ts.isJsxAttribute?.(cur)) return 'jsx';
    cur = cur.parent;
  }
  return 'other';
}

const findings = [];
const byFile = {};
for (const file of roots.flatMap((r) => walk(r))) {
  if (file.endsWith('en.ts') || /[\\/]i18n[\\/]/.test(file)) continue;
  const text = fs.readFileSync(file, 'utf8');
  if (!CJK.test(text)) continue;
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  function add(node, display) {
    if (insideI18nCall(node) || isTypeOrImport(node) || isDeclName(node)) return;
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    const line = sf.getLineAndCharacterOfPosition(node.getStart()).line + 1;
    findings.push({ file: rel, line, kind: kindOf(node), text: display });
    byFile[rel] = (byFile[rel] ?? 0) + 1;
  }
  function visit(node) {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      if (CJK.test(node.text)) add(node, node.text);
    } else if (ts.isTemplateExpression(node)) {
      const joined = [node.head.text, ...node.templateSpans.flatMap((s) => [s.literal.text])].join('{}');
      if (CJK.test(joined)) add(node, joined);
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
}

if (json) {
  console.log(JSON.stringify({ total: findings.length, byFile, findings }, null, 2));
  process.exit(0);
}
if (list) {
  for (const f of findings) console.log(`${f.file}:${f.line} [${f.kind}] ${f.text.replace(/\s+/g, ' ').slice(0, 160)}`);
  console.log(`\n共 ${findings.length} 条候选（未走 t() 的中文字符串字面量）`);
  process.exit(0);
}
const top = Object.entries(byFile).sort((a, b) => b[1] - a[1]);
console.log(`共 ${findings.length} 条候选，涉及 ${Object.keys(byFile).length} 个文件`);
for (const [f, n] of top.slice(0, 30)) console.log(`  ${String(n).padStart(4)}  ${f}`);
if (top.length > 30) console.log(`  … 其余 ${top.length - 30} 个文件用 --list 查看`);
