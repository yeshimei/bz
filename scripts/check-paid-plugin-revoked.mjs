#!/usr/bin/env node
/* ============================================================
 * check-paid-plugin-revoked.mjs —— 付费插件停用名单的发布前体检
 *
 *   node scripts/check-paid-plugin-revoked.mjs
 *   node scripts/check-paid-plugin-revoked.mjs --online
 *
 * 钉死的几条不变量（违反任何一条都退出 1）：
 *   1. docs/revoked.json 签名有效；
 *   2. 包里烘焙的 BUILTIN_REVOKED_UPDATED_AT === 本仓 docs.updatedAt；
 *   3. docs 里的每个码号 / 摘要都进了内置名单；
 *   4. 内置名单里的 BZR- 码号必须也出现在本仓 docs 里（不能只在离线快照里）；
 *   5. Reader / Review / Bill 三边的 BZR- 码号集合必须完全一致
 *      —— 赞助人码一枚三插件通用，封一边等于没封。
 *
 * --online 再加一层：三个渠道都拉一遍，验签、比版本；线上版本不能比内置旧，
 * 且线上 BZR 集合不能漏本仓 docs 里的码号。国内直连 GitHub raw 常失败，
 * 只要 GitHub / 反代 / 码云任意一条通过即可。
 *
 * 新付费插件接入：在 PLUGINS 里加一项（root / builtin / pubkey / urls），
 * 然后把它加入 BZR 三边一致检查。
 * ============================================================ */
import { createPublicKey, verify } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`))
  return hit ? resolve(hit.slice(name.length + 3)) : fallback
}
const ONLINE = process.argv.includes('--online')

const PLUGINS = {
  'bz Reader': {
    root: arg('reader', join(root, '..', 'bz-reader')),
    builtin: 'src/data/revoked-builtin.ts',
    pubkey: 'src/data/license.ts',
    urls: [
      'https://raw.githubusercontent.com/yeshimei/bz-reader/master/docs/revoked.json',
      'https://gh-proxy.com/https://raw.githubusercontent.com/yeshimei/bz-reader/master/docs/revoked.json',
      'https://gitee.com/ntbl/bz-reader/raw/master/docs/revoked.json',
    ],
  },
  'bz Review': {
    root: arg('review', join(root, '..', 'bz-review')),
    builtin: 'src/data/revoked-builtin.ts',
    pubkey: 'src/data/license.ts',
    urls: [
      'https://raw.githubusercontent.com/yeshimei/bz-review/master/docs/revoked.json',
      'https://gh-proxy.com/https://raw.githubusercontent.com/yeshimei/bz-review/master/docs/revoked.json',
      'https://gitee.com/ntbl/bz-review/raw/master/docs/revoked.json',
    ],
  },
  'bz Bill': {
    root: arg('bill', join(root, '..', 'bz-bill')),
    builtin: 'src/license/revoked-builtin.ts',
    pubkey: 'src/license/verify.ts',
    urls: [
      'https://raw.githubusercontent.com/yeshimei/bz-bill/master/docs/revoked.json',
      'https://gh-proxy.com/https://raw.githubusercontent.com/yeshimei/bz-bill/master/docs/revoked.json',
      'https://gitee.com/ntbl/bz-bill/raw/master/docs/revoked.json',
    ],
  },
}

const problems = []
const fail = (msg) => problems.push(msg)
const read = (p) => readFileSync(p, 'utf8')

function signText(doc) {
  const ids = [...(doc.ids ?? [])].map((x) => String(x).trim().toUpperCase()).sort()
  const hashes = [...(doc.hashes ?? [])].map((x) => String(x).trim().toLowerCase()).sort()
  return ['bzr-revoked', String(doc.v), String(doc.updatedAt), ids.join(','), hashes.join(',')].join('\n')
}

function publicKeyOf(src) {
  const m = /PUBKEY_SPKI_B64\s*=\s*\n?\s*'([^']+)'/.exec(src)
  if (!m) throw new Error('找不到 PUBKEY_SPKI_B64')
  return m[1].trim()
}

function verifyDoc(doc, spki) {
  try {
    if (!doc || doc.v !== 1 || typeof doc.updatedAt !== 'number' || !Array.isArray(doc.ids) || !Array.isArray(doc.hashes)) {
      return false
    }
    if (typeof doc.sig !== 'string' || Buffer.from(doc.sig, 'base64url').length !== 64) return false
    const key = createPublicKey({ key: Buffer.from(spki, 'base64'), format: 'der', type: 'spki' })
    return verify(
      'sha256',
      Buffer.from(signText(doc), 'utf8'),
      { key, dsaEncoding: 'ieee-p1363' },
      Buffer.from(doc.sig, 'base64url'),
    )
  } catch {
    return false
  }
}

const local = new Map()

for (const [name, cfg] of Object.entries(PLUGINS)) {
  const docPath = join(cfg.root, 'docs', 'revoked.json')
  const builtinPath = join(cfg.root, cfg.builtin)
  const pubPath = join(cfg.root, cfg.pubkey)
  for (const [label, p] of [['docs', docPath], ['builtin', builtinPath], ['pubkey', pubPath]]) {
    if (!existsSync(p)) fail(`${name} · 缺少 ${label}（${p}）`)
  }
  if (!existsSync(docPath) || !existsSync(builtinPath) || !existsSync(pubPath)) continue

  let doc
  try {
    doc = JSON.parse(read(docPath))
  } catch (e) {
    fail(`${name} · docs/revoked.json 不是合法 JSON：${e.message}`)
    continue
  }
  const spki = publicKeyOf(read(pubPath))
  if (!verifyDoc(doc, spki)) fail(`${name} · docs/revoked.json 签名无效`)

  const builtinSrc = read(builtinPath)
  const builtinAt = Number((/BUILTIN_REVOKED_UPDATED_AT\s*=\s*(\d+)/.exec(builtinSrc) ?? [])[1])
  if (!builtinAt || builtinAt !== Number(doc.updatedAt)) {
    fail(`${name} · 内置版本 ${builtinAt || '缺失'} ≠ docs ${doc.updatedAt}（跑 npm run gen:revoked）`)
  }

  const docIds = [...new Set((doc.ids ?? []).map((x) => String(x).trim().toUpperCase()).filter(Boolean))]
  const docHashes = [...new Set((doc.hashes ?? []).map((x) => String(x).trim().toLowerCase()).filter(Boolean))]
  const builtinIds = new Set(
    [...builtinSrc.matchAll(/'([^']+)'/g)].map((m) => m[1].trim().toUpperCase()).filter((x) => /^(BZR|BZB|REV)-/.test(x)),
  )
  for (const id of docIds) {
    if (!builtinIds.has(id)) fail(`${name} · 内置名单漏了 ${id}（跑 npm run gen:revoked）`)
  }
  for (const h of docHashes) {
    if (!builtinSrc.toLowerCase().includes(`'${h}'`)) fail(`${name} · 内置名单漏了摘要 ${h}（跑 npm run gen:revoked）`)
  }
  for (const id of builtinIds) {
    if (id.startsWith('BZR-') && !docIds.includes(id)) {
      fail(`${name} · ${id} 只在离线内置名单里，线上 docs 没有；联网后它会复活，必须写进 docs`)
    }
  }

  local.set(name, {
    cfg,
    doc,
    spki,
    builtinAt,
    docIds,
    docHashes,
    bzr: new Set(docIds.filter((id) => id.startsWith('BZR-'))),
  })
}

/* 三边赞助人名单必须一致：封一边等于没封 */
const names = Object.keys(PLUGINS)
const allBzr = new Set()
for (const v of local.values()) for (const id of v.bzr) allBzr.add(id)
for (const [name, v] of local) {
  for (const id of allBzr) {
    if (!v.bzr.has(id)) fail(`${name} · 赞助人码 ${id} 不在本仓 docs 里；封赞助人码必须三边都写`)
  }
}

async function fetchDoc(url, timeoutMs = 12_000) {
  const bust = `${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`
  try {
    const resp = await fetch(bust, { signal: AbortSignal.timeout(timeoutMs) })
    if (!resp.ok) return { ok: false, why: `HTTP ${resp.status}` }
    return { ok: true, body: await resp.text() }
  } catch (e) {
    return { ok: false, why: e instanceof Error ? e.name : String(e) }
  }
}

const online = new Map()

if (ONLINE) {
  for (const [name, v] of local) {
    const attempts = await Promise.all(
      v.cfg.urls.map(async (url) => {
        const got = await fetchDoc(url)
        if (!got.ok) return { url, ...got }
        try {
          const doc = JSON.parse(got.body)
          if (!verifyDoc(doc, v.spki)) return { url, ok: false, why: '签名无效' }
          if (doc.updatedAt < v.builtinAt) return { url, ok: false, why: `版本旧（${doc.updatedAt} < ${v.builtinAt}）`, doc }
          return { url, ok: true, doc }
        } catch {
          return { url, ok: false, why: '不是合法 JSON' }
        }
      }),
    )
    const good = attempts.filter((a) => a.ok).sort((a, b) => b.doc.updatedAt - a.doc.updatedAt)[0]
    if (!good) {
      fail(`${name} · 三个线上渠道都没有可用名单：${attempts.map((a) => `${a.url.split('/')[2]} ${a.why}`).join('；')}`)
      continue
    }
    const onlineIds = new Set((good.doc.ids ?? []).map((x) => String(x).trim().toUpperCase()))
    for (const id of v.docIds) {
      if (!onlineIds.has(id)) fail(`${name} · 线上名单漏了本仓 ${id}（推送不完整？）`)
    }
    online.set(name, { doc: good.doc, url: good.url, ids: onlineIds })
  }

  /* 线上 BZR 集合也要三边一致；只比线上实际拉到的那份 */
  if (online.size === local.size) {
    const remoteBzr = new Set()
    for (const v of online.values()) for (const id of [...v.ids].filter((x) => x.startsWith('BZR-'))) remoteBzr.add(id)
    for (const [name, v] of online) {
      const own = new Set([...v.ids].filter((x) => x.startsWith('BZR-')))
      for (const id of remoteBzr) {
        if (!own.has(id)) fail(`${name} · 线上漏了赞助人码 ${id}；三边线上名单不一致`)
      }
    }
  }
}

console.log('插件            本地版本      内置版本      码号   BZR   线上')
console.log('----------------------------------------------------------------------')
for (const [name, v] of local) {
  const o = online.get(name)
  console.log(
    `${name.padEnd(14)} ${String(v.doc.updatedAt).padEnd(13)} ${String(v.builtinAt).padEnd(13)} ${String(v.docIds.length).padEnd(4)} ${String(v.bzr.size).padEnd(4)} ${o ? `${o.doc.updatedAt}（${o.url.includes('gitee') ? '码云' : o.url.includes('gh-proxy') ? '反代' : 'GitHub'}）` : '-'}`,
  )
}

if (problems.length) {
  console.error(`\n✗ 停用名单体检有 ${problems.length} 处问题：`)
  for (const p of problems) console.error(`  · ${p}`)
  process.exit(1)
}
console.log(`\n✓ 三边停用名单一致：签名 / 内置版本 / 码号 / 赞助人同步${ONLINE ? ' / 线上渠道' : ''}`)
