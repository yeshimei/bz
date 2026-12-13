#!/usr/bin/env node
/* ============================================================
 * revoke-sponsor-all.mjs —— 一枚赞助人码，三边一起封
 *
 *   node scripts/revoke-sponsor-all.mjs --id BZR-AF-2026-0017 --push
 *   node scripts/revoke-sponsor-all.mjs --unrevoke BZR-AF-2026-0017 --push
 *   node scripts/revoke-sponsor-all.mjs --backfill --push
 *   node scripts/revoke-sponsor-all.mjs --backfill --dry-run
 *
 * 为什么要有它：
 *   赞助人码（BZR-*）一枚能在 bz Reader / bz Review / bz Bill 三个插件激活。
 *   只封一边 = 看起来封了，另外两个照常用。以前靠人记「两边各封一次」，
 *   现在一条命令把三边名单一起改、一起签、一起推。
 *
 * 默认只写本地并重生成内置名单，不推送。加 --push 才推三仓的 docs/revoked.json，
 * 且只推这一个文件（用临时 worktree 从远端分支起步，不夹带本地未发布的提交）。
 *
 * --backfill：把 Reader 线上已经封掉的 BZR- 码号，补进 Review / Bill 的名单。
 * 2026-12-13 第一次跑就是补这个历史缺口。
 * ============================================================
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, copyFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import os from 'node:os'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')

const argv = process.argv.slice(2)
const flag = (name) => argv.includes(name)
const value = (name) => {
  const i = argv.indexOf(name)
  return i >= 0 ? String(argv[i + 1] ?? '').trim() : ''
}
const values = (name) => {
  const out = []
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] !== name) continue
    const v = String(argv[i + 1] ?? '').trim()
    if (v && !v.startsWith('--')) out.push(v)
  }
  return out
}
const dryRun = flag('--dry-run')
const push = flag('--push')
const doGen = !flag('--no-gen')
const backfill = flag('--backfill')
const message = value('--message') || 'fix(license): 同步赞助人停用名单'

function argPath(name, fallback) {
  const hit = argv.find((a) => a.startsWith(`--${name}=`))
  return hit ? resolve(hit.slice(name.length + 3)) : fallback
}

const REPOS = [
  { name: 'bz Reader', dir: argPath('reader', join(root, '..', 'bz-reader')), branch: 'master', builtin: 'src/data/revoked-builtin.ts' },
  { name: 'bz Review', dir: argPath('review', join(root, '..', 'bz-review')), branch: 'master', builtin: 'src/data/revoked-builtin.ts' },
  { name: 'bz Bill', dir: argPath('bill', join(root, '..', 'bz-bill')), branch: 'main', builtin: 'src/license/revoked-builtin.ts' },
]

function fail(msg) {
  console.error(`✗ ${msg}`)
  process.exit(1)
}

function readDoc(repo) {
  const p = join(repo.dir, 'docs', 'revoked.json')
  if (!existsSync(p)) fail(`${repo.name} 找不到 ${p}`)
  try {
    return JSON.parse(readFileSync(p, 'utf8'))
  } catch (e) {
    fail(`${repo.name} docs/revoked.json 不是合法 JSON：${e.message}`)
  }
}

function bzrIds(doc) {
  return new Set((doc.ids ?? []).map((x) => String(x).trim().toUpperCase()).filter((x) => x.startsWith('BZR-')))
}

function runNode(repo, args) {
  execFileSync(process.execPath, args, { cwd: repo.dir, stdio: 'inherit' })
}

function gitAt(cwd, args, { quiet = false } = {}) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit',
  })
}

function gitOut(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

function remoteDoc(repo) {
  try {
    const raw = gitOut(repo.dir, ['show', `origin/${repo.branch}:docs/revoked.json`])
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function sameDoc(a, b) {
  if (!a || !b) return false
  const norm = (d) => ({
    v: d.v,
    updatedAt: d.updatedAt,
    ids: [...(d.ids ?? [])].map((x) => String(x).trim().toUpperCase()).sort(),
    hashes: [...(d.hashes ?? [])].map((x) => String(x).trim().toLowerCase()).sort(),
  })
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b))
}

function onlyDocsChanged(repo) {
  const allowed = new Set(['docs/revoked.json', repo.builtin]);
  const changed = gitOut(repo.dir, ['status', '--porcelain', '--untracked-files=no'])
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
    .map((line) => line.replace(/^.. /, '').replace(/\\/g, '/'));
  return changed.every((path) => allowed.has(path));
}

function syncLocal(repo) {
  if (!onlyDocsChanged(repo)) {
    console.error(`! ${repo.name} 还有别的本地改动，跳过把远端提交合并回本地`)
    return
  }
  try {
    gitOut(repo.dir, ['checkout', '--', 'docs/revoked.json'])
    gitOut(repo.dir, ['fetch', 'origin', repo.branch])
    gitOut(repo.dir, ['merge', '--no-edit', `origin/${repo.branch}`])
    console.log(`✓ ${repo.name} 本地已合并远端名单提交`)
  } catch (e) {
    try {
      gitOut(repo.dir, ['merge', '--abort'])
    } catch {
      /* ignore */
    }
    console.error(`! ${repo.name} 合并远端名单失败，请手动处理：${String(e.message || e).slice(0, 200)}`)
  }
}

function pushDocsOnly(repo) {
  const local = readDoc(repo)
  gitOut(repo.dir, ['fetch', 'origin', repo.branch])
  const remote = remoteDoc(repo)
  if (sameDoc(local, remote)) {
    console.log(`· ${repo.name} 远端名单已是最新，跳过推送`)
    return false
  }
  if (remote && Number(remote.updatedAt) >= Number(local.updatedAt)) {
    console.error(`! ${repo.name} 远端名单版本 ${remote.updatedAt} 不早于本地 ${local.updatedAt}，不覆盖`)
    return false
  }

  const stamp = `${Date.now()}-${repo.name.replace(/[^\w]/g, '')}`
  const tmp = join(os.tmpdir(), `bz-revoke-${stamp}`)
  let added = false
  try {
    gitAt(repo.dir, ['worktree', 'add', '--detach', tmp, `origin/${repo.branch}`], { quiet: true })
    added = true
    copyFileSync(join(repo.dir, 'docs', 'revoked.json'), join(tmp, 'docs', 'revoked.json'))
    gitAt(tmp, ['add', 'docs/revoked.json'], { quiet: true })
    try {
      gitAt(tmp, ['commit', '-m', message], { quiet: true })
    } catch {
      console.log(`· ${repo.name} 远端内容与本地相同，无需提交`)
      return false
    }
    gitAt(tmp, ['push', 'origin', `HEAD:${repo.branch}`])
    try {
      gitAt(tmp, ['push', 'gitee', `HEAD:${repo.branch}`])
    } catch (e) {
      console.error(`! ${repo.name} 已推到 GitHub，但码云失败：${String(e.message || e).slice(0, 300)}`)
      return false
    }
    console.log(`✓ ${repo.name} docs/revoked.json 已推 GitHub + 码云`)
    return true
  } finally {
    if (added) {
      try {
        gitAt(repo.dir, ['worktree', 'remove', '--force', tmp], { quiet: true })
      } catch {
        /* ignore */
      }
    }
  }
}

/* ---------- 入口 ---------- */

const ids = values('--id').map((x) => x.toUpperCase())
const removed = values('--unrevoke').map((x) => x.toUpperCase())
const BZR_RE = /^BZR-[A-Z0-9][A-Z0-9-]{2,39}$/
for (const id of [...ids, ...removed]) {
  if (!BZR_RE.test(id)) fail(`只处理赞助人码（BZR-*）：${id}`)
}
if (!ids.length && !removed.length && !backfill) {
  fail('用法：--id BZR-... | --unrevoke BZR-... | --backfill [--push] [--dry-run]')
}

const docs = new Map()
for (const repo of REPOS) docs.set(repo.name, readDoc(repo))

/* 补历史缺口：Reader 线上封过的 BZR 号，Review / Bill 漏了的补上 */
let backfillIds = []
if (backfill) {
  const reader = REPOS.find((r) => r.name === 'bz Reader')
  backfillIds = [...bzrIds(docs.get(reader.name))]
  console.log(`Reader 线上有 ${backfillIds.length} 枚 BZR 停用码，检查另外两仓是否漏写`)
}

const plan = []
for (const repo of REPOS) {
  const doc = docs.get(repo.name)
  const own = bzrIds(doc)
  const add = new Set(ids)
  const remove = new Set(removed)
  if (backfill && repo.name !== 'bz Reader') {
    for (const id of backfillIds) if (!own.has(id)) add.add(id)
  }
  const todoAdd = [...add].filter((id) => !own.has(id))
  const todoRemove = [...remove].filter((id) => own.has(id))
  plan.push({ repo, todoAdd, todoRemove })
}

for (const { repo, todoAdd, todoRemove } of plan) {
  if (!todoAdd.length && !todoRemove.length) {
    console.log(`· ${repo.name} 无需改动`)
    continue
  }
  if (todoAdd.length) console.log(`  ${repo.name} 加：${todoAdd.join(', ')}`)
  if (todoRemove.length) console.log(`  ${repo.name} 删：${todoRemove.join(', ')}`)
}

if (dryRun) {
  console.log('\n[dry-run] 没有改文件、没有推送')
  process.exit(0)
}

let changed = false
for (const { repo, todoAdd, todoRemove } of plan) {
  if (!todoAdd.length && !todoRemove.length) continue
  for (const id of todoAdd) runNode(repo, ['scripts/revoke-license.mjs', '--id', id])
  for (const id of todoRemove) runNode(repo, ['scripts/revoke-license.mjs', '--unrevoke', id])
  changed = true
  if (doGen) {
    runNode(repo, ['scripts/gen-revoked-builtin.mjs'])
  }
}

if (!changed) {
  console.log('✓ 三边名单已经一致，没有新改动')
  if (!push) process.exit(0)
}

if (!push) {
  console.log('\n· 已写入并重签本地名单（未推送）。确认后加 --push 推三仓。')
  process.exit(0)
}

/* --push 不只看这次新改的仓：上次只写没推、或本地工作区已有签名名单，
   也一并对比远端后推上去。Reader 没改动时 sameDoc 会跳过。 */
const pushedRepos = []
for (const repo of REPOS) {
  if (pushDocsOnly(repo)) pushedRepos.push(repo)
}

if (pushedRepos.length) {
  for (const repo of pushedRepos) syncLocal(repo)
}

console.log('\n下一步：node scripts/check-paid-plugin-revoked.mjs --online')
