// ================================================================
// B站下载器 - 核心逻辑测试（node:test，零依赖）
// 纯函数 + mock 网络（wbi 签名、解析、CDN 节点切换）
// ================================================================
const { test } = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { EventEmitter } = require('events')
const { spawnSync } = require('child_process')
const core = require('../core')

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bili-core-test-'))

// 真实 ffmpeg 集成测试条件（无 ffmpeg 时跳过，保证 CI/无二进制环境可跑）
const hasFfmpeg = (() => { try { return spawnSync('ffmpeg', ['-version']).status === 0 } catch { return false } })()

// ---------- 纯函数 ----------

test('extractBv：从各种链接提取 BV 号', () => {
  assert.equal(core.extractBv('https://www.bilibili.com/video/BV1GJ411x7h7/?spm_id_from=333.999'), 'BV1GJ411x7h7')
  assert.equal(core.extractBv('BV1GJ411x7h7'), 'BV1GJ411x7h7')
  assert.equal(core.extractBv('b23.tv/BV1GJ411x7h7'), 'BV1GJ411x7h7')
  assert.equal(core.extractBv('https://example.com/no-bv-here'), '')
})

test('sanitizeName：非法字符替换 + 长度截断', () => {
  assert.equal(core.sanitizeName('a/b\\c:d*e?f"g<h>i|j'), 'a_b_c_d_e_f_g_h_i_j')
  assert.equal(core.sanitizeName('  多个   空格  '), '多个 空格')
  assert.equal(core.sanitizeName('x'.repeat(200)).length, 80)
  assert.equal(core.sanitizeName('   '), '视频')
})

test('buildFileName：裁切/压缩标记组合（时间恒显小时位）', () => {
  const base = { title: '测试视频', bv: 'BV1GJ411x7h7', trimmed: false, compressed: false, start: 0, end: 120, duration: 120, crf: null }
  assert.equal(core.buildFileName(base), '测试视频_BV1GJ411x7h7.mp4')
  assert.equal(core.buildFileName({ ...base, compressed: true, crf: 23 }), '测试视频_BV1GJ411x7h7_crf23.mp4')
  assert.equal(core.buildFileName({ ...base, trimmed: true, start: 10, end: 80 }), '测试视频_BV1GJ411x7h7_clip_00-00-10-00-01-20.mp4')
  assert.equal(core.buildFileName({ ...base, trimmed: true, start: 10, end: 80, compressed: true, crf: 18 }), '测试视频_BV1GJ411x7h7_clip_00-00-10-00-01-20_crf18.mp4')
  // 全片范围不算裁切
  assert.equal(core.buildFileName({ ...base, trimmed: true, start: 0, end: 120 }), '测试视频_BV1GJ411x7h7.mp4')
  // 分P 文件名带 P 标记
  assert.equal(core.buildFileName({ ...base, page: 'P2', trimmed: true, start: 10, end: 80 }), '测试视频_BV1GJ411x7h7_P2_clip_00-00-10-00-01-20.mp4')
})

test('needsCompressFallback：压缩件严格更大才回退（相等/更小/stat 异常都不回退）', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bili-fallback-'))
  const small = path.join(d, 'small.bin')
  const big = path.join(d, 'big.bin')
  const equal = path.join(d, 'equal.bin')
  fs.writeFileSync(small, Buffer.alloc(10))
  fs.writeFileSync(big, Buffer.alloc(20))
  fs.writeFileSync(equal, Buffer.alloc(10))
  // 压缩件 > 压缩输入 → 回退（采纳原文件）
  assert.equal(core.needsCompressFallback(small, big), true)
  // 压缩件 <= 压缩输入 → 不回退（采纳压缩件）
  assert.equal(core.needsCompressFallback(big, small), false)
  assert.equal(core.needsCompressFallback(small, equal), false)
  // 输入文件缺失（stat 异常）→ 保守不回退
  assert.equal(core.needsCompressFallback(path.join(d, 'no.bin'), big), false)
  fs.rmSync(d, { recursive: true, force: true })
})

test('decodeBatchArg：b64: 前缀 base64 解码（shell 安全形态）；else JSON 直解析（手动命令行）；坏 JSON 双形态抛 SyntaxError', () => {
  const task = { url: 'BV1GJ411x7h7', start: '0:12', end: '1:30', page: null, options: { compress: true, crf: 23 } }
  const b64 = Buffer.from(JSON.stringify(task), 'utf8').toString('base64')
  // b64: 前缀 → base64 解码（插件经 shell 启动的形态，P2-5）
  assert.deepEqual(core.decodeBatchArg('b64:' + b64), task)
  // 无前缀 → 按 JSON 直解析（手动命令行形态）
  assert.deepEqual(core.decodeBatchArg(JSON.stringify(task)), task)
  // 坏 JSON：直传形态
  assert.throws(() => core.decodeBatchArg('{"url":'), SyntaxError)
  // 坏 JSON：b64: 形态（解码后仍是坏 JSON）
  assert.throws(() => core.decodeBatchArg('b64:' + Buffer.from('{', 'utf8').toString('base64')), SyntaxError)
})

test('uniquePath：重名自动加序号', () => {
  const f = path.join(tmp, '重名.mp4')
  fs.writeFileSync(f, 'x')
  const f2 = core.uniquePath(f)
  assert.notEqual(f2, f)
  fs.writeFileSync(f2, 'x')
  const f3 = core.uniquePath(f)
  assert.equal(f3, path.join(tmp, '重名_3.mp4'))
})

test('fmtDuration / fmtTime / fmtSec / fmtEta 格式化（恒显小时位）', () => {
  assert.equal(core.fmtDuration(65), '00:01:05')
  assert.equal(core.fmtDuration(3600), '01:00:00')
  assert.equal(core.fmtDuration(6000), '01:40:00')
  assert.equal(core.fmtTime(65), '00-01-05')
  assert.equal(core.fmtTime(3600), '01-00-00')
  assert.equal(core.fmtSec(65.26), '65.3')
  assert.equal(core.fmtSec(3600), '3600')
  assert.equal(core.fmtEta(125), '02:05')
  assert.equal(core.fmtEta(-1), '?')
  assert.equal(core.fmtEta(NaN), '?')
})

test('parseTimeInput：HH:MM:SS.S / MM:SS / 裸秒 解析', () => {
  assert.equal(core.parseTimeInput('01:23:45'), 5025)
  assert.equal(core.parseTimeInput('01:23:45.6'), 5025.6)
  assert.equal(core.parseTimeInput('02:05'), 125)
  assert.equal(core.parseTimeInput('125'), 125)
  assert.equal(core.parseTimeInput(' 30.5 '), 30.5)
  assert.equal(core.parseTimeInput(''), null)
  assert.equal(core.parseTimeInput('abc'), null)
  assert.equal(core.parseTimeInput('1:2:3:4'), null)
  assert.equal(core.parseTimeInput('12:99'), 819)
})

test('qualityLabel：高度与帧率标签', () => {
  assert.equal(core.qualityLabel({ height: 2160, fps: 60 }), '4K 60帧')
  assert.equal(core.qualityLabel({ height: 1440 }), '2K')
  assert.equal(core.qualityLabel({ height: 1080, fps: 30 }), '1080P')
  assert.equal(core.qualityLabel({ height: 720, fps: 120 }), '720P 120帧')
})

test('wbi 签名：mixin key 与 w_rid 结构', () => {
  const mixin = core.getMixinKey('abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyz')
  assert.equal(mixin.length, 32)
  const before = Date.now() / 1000
  const qs = core.wbiSign({ bvid: 'BV1GJ411x7h7', cid: 1 }, 'imgkey', 'subkey')
  const after = Date.now() / 1000
  assert.ok(qs.includes('w_rid='))
  const wts = parseInt(qs.match(/wts=(\d+)/)[1])
  assert.ok(wts >= Math.floor(before) && wts <= Math.ceil(after))
  assert.match(qs, /^bvid=/)
})

// ---------- JSON / Cookie 文件 ----------

test('readJson / writeJson：容错与写回', () => {
  const f = path.join(tmp, 'data.json')
  assert.deepEqual(core.readJson(f, { def: 1 }), { def: 1 })   // 不存在 → 默认
  core.writeJson(f, { a: 1 })
  assert.deepEqual(core.readJson(f, {}), { a: 1 })
  fs.writeFileSync(f, 'not json{{{')
  assert.deepEqual(core.readJson(f, 'fallback'), 'fallback')   // 损坏 → 默认
})

test('loadCookies / saveCookies：格式与容错', () => {
  const f = path.join(tmp, 'cookies.json')
  assert.equal(core.loadCookies(f), null)
  core.saveCookies(f, '  SESSDATA=abc; bili_jct=def  ')
  const saved = JSON.parse(fs.readFileSync(f, 'utf8'))
  assert.equal(saved.cookie, 'SESSDATA=abc; bili_jct=def')
  assert.ok(saved.savedAt)
  assert.equal(core.loadCookies(f), 'SESSDATA=abc; bili_jct=def')
})

// ---------- parseVideo（mock 网络）----------

function mockFetch(handlers) {
  return async (url, headers) => {
    for (const [pat, fn] of handlers) {
      if (pat.test(url)) return fn(url, headers)
    }
    throw new Error(`无 mock 路由: ${url}`)
  }
}
function navOk() {
  return { code: 0, data: { wbi_img: { img_url: 'https://i0.hdslb.com/bfs/wbi/abc123456789.png', sub_url: 'https://i0.hdslb.com/bfs/wbi/def987654321.png' } } }
}
function viewOk() {
  return {
    code: 0,
    data: {
      title: '测试视频', owner: { name: 'UP主' }, duration: 120, pic: 'https://i0.hdslb.com/bfs/archive/cover.jpg', cid: 1001,
      pages: [
        { cid: 1001, page: 1, part: 'P1 引子', duration: 120 },
        { cid: 1002, page: 2, part: 'P2 正片', duration: 90 },
      ],
    },
  }
}
function playOk() {
  return {
    code: 0,
    data: {
      dash: {
        video: [
          { height: 1080, codecs: 'avc1.640028', frameRate: 30000 / 1001, baseUrl: 'https://cdn1/v1080.m4s', backupUrl: [], size: 1000000 },
          { height: 1080, codecs: 'hevc', frameRate: 30000 / 1001, baseUrl: 'https://cdn1/v1080h.m4s', backupUrl: [], size: 800000 },
          { height: 720, codecs: 'avc1.64001f', frameRate: 30000 / 1001, baseUrl: 'https://cdn1/v720.m4s', backupUrl: [], size: 500000 },
        ],
        audio: [{ baseUrl: 'https://cdn1/a.m4s', backupUrl: [], size: 300000 }],
      },
    },
  }
}

test('parseVideo：成功解析（avc 优先，1080P 只留一个代表）', async () => {
  const fetchJson = mockFetch([
    [/nav$/, navOk],
    [/view\?/, viewOk],
    [/playurl/, playOk],
  ])
  const info = await core.parseVideo({ url: 'https://www.bilibili.com/video/BV1GJ411x7h7', fetchJson })
  assert.equal(info.title, '测试视频')
  assert.equal(info.uploader, 'UP主')
  assert.equal(info.duration, 120)
  assert.equal(info.bvid, 'BV1GJ411x7h7')
  assert.equal(info.cid, 1001)
  assert.equal(info.maxHeight, 1080)
  assert.equal(info.pages.length, 2)      // 分P 列表透出
  assert.equal(info.pages[0].cid, 1001)
  assert.equal(info.pages[1].cid, 1002)
  assert.equal(info.pages[1].title, 'P2 正片')
  assert.equal(info.pages[1].duration, 90)
  // 1080P 只保留 avc 代表
  assert.deepEqual(info.formats.map(f => f.height), [1080, 720])
})

test('parseVideo：无 BV 号直接报错（不触发网络）', async () => {
  let called = false
  const fetchJson = async () => { called = true }
  await assert.rejects(core.parseVideo({ url: 'https://example.com/x', fetchJson }), /无法从链接中识别 BV 号/)
  assert.equal(called, false)
})

test('parseVideo：view API 错误码抛出', async () => {
  const fetchJson = mockFetch([
    [/nav$/, navOk],
    [/view\?/, () => ({ code: -404, message: '啥都木有' })],
  ])
  await assert.rejects(core.parseVideo({ url: 'BV1GJ411x7h7', fetchJson }), /视频信息获取失败/)
})

test('parseVideo：无视频流报错', async () => {
  const fetchJson = mockFetch([
    [/nav$/, navOk],
    [/view\?/, viewOk],
    [/playurl/, () => ({ code: 0, data: { dash: { video: [], audio: [] } } })],
  ])
  await assert.rejects(core.parseVideo({ url: 'BV1GJ411x7h7', fetchJson }), /未找到可下载的视频流/)
})

// ---------- downloadStream（mock https.get：CDN 节点切换）----------

// mock get：behavior(url) => {status, headers?, chunks?, noEnd?} 或 Error（连接失败）
function mockGet(behavior) {
  return (url, opts, cb) => {
    const req = new EventEmitter()
    req.destroy = () => { req._destroyed = true }
    setTimeout(() => {
      try {
        const b = behavior(url, opts)
        if (b instanceof Error) return req.emit('error', b)
        const res = new EventEmitter()
        res.statusCode = b.status || 200
        res.headers = b.headers || {}
        res.resume = () => {}   // 真实 IncomingMessage 有此方法，非 2xx 分支会调用
        cb(res)
        if (b.status && b.status !== 200 && b.status !== 206) return res.emit('end')   // 非 2xx：resume 后尝试下一节点
        for (const c of b.chunks) res.emit('data', c)
        if (!b.noEnd) res.emit('end')   // noEnd=true 模拟死节点（连接着但永不结束）
      } catch (e) { req.emit('error', e) }
    }, 0)
    return req
  }
}

test('downloadStream：首节点失败自动切换备用节点', async () => {
  const out = path.join(tmp, 'dl1.m4s')
  const get = mockGet(url => {
    if (url.includes('cdn1')) return { status: 500 }
    return { status: 200, chunks: [Buffer.from('hello'), Buffer.from(' world')] }
  })
  const diag = []
  await core.downloadStream({
    urls: ['https://cdn1/v.m4s', 'https://cdn2/v.m4s'], outPath: out, referer: 'https://www.bilibili.com',
    onDiag: t => diag.push(t), get,
  })
  assert.equal(fs.readFileSync(out, 'utf8'), 'hello world')
  assert.ok(diag.some(t => t.includes('cdn1')))
  assert.ok(diag.some(t => t.includes('cdn2')))
})

test('downloadStream：连接失败切换节点', async () => {
  const out = path.join(tmp, 'dl2.m4s')
  const get = mockGet(url => {
    if (url.includes('cdn1')) return new Error('ECONNREFUSED')
    return { status: 206, chunks: [Buffer.from('ok')] }
  })
  await core.downloadStream({ urls: ['https://cdn1/v.m4s', 'https://cdn2/v.m4s'], outPath: out, referer: 'x', get })
  assert.equal(fs.readFileSync(out, 'utf8'), 'ok')
})

test('downloadStream：全部节点失败抛出', async () => {
  const out = path.join(tmp, 'dl3.m4s')
  const get = mockGet(() => ({ status: 500 }))
  await assert.rejects(
    core.downloadStream({ urls: ['https://cdn1/v.m4s', 'https://cdn2/v.m4s'], outPath: out, referer: 'x', get }),
    /所有 CDN 节点均失败/
  )
})

test('downloadStream：取消后立即中止（ABORTED 标志）', async () => {
  const out = path.join(tmp, 'dl4.m4s')
  core.resetAbort()
  core.abortAll()
  await assert.rejects(
    core.downloadStream({ urls: ['https://cdn1/v.m4s'], outPath: out, referer: 'x', get: mockGet(() => ({ status: 200, chunks: [] })) }),
    /已中止/
  )
  core.resetAbort()
})

test('downloadStream：拿不到总大小时 percent 为 null（不再假报固定 25%）', async () => {
  const out = path.join(tmp, 'dl-size.mp4')
  const progs = []
  await core.downloadStream({
    urls: ['https://cdn1/v.m4s'], outPath: out, referer: 'x',
    onProgress: p => progs.push(p),
    get: mockGet(() => ({ status: 200, chunks: [Buffer.from('hello'), Buffer.from(' world')] })),
  })
  assert.equal(fs.readFileSync(out, 'utf8'), 'hello world')
  assert.ok(progs.length > 0)
  for (const p of progs) assert.ok(p.percent === null, `percent 应 null（无总大小），实际 ${p.percent}`)
})

test('downloadStream：Content-Length 提供总大小 → 真进度到 100%', async () => {
  const out = path.join(tmp, 'dl-cl.mp4')
  const progs = []
  const data = Buffer.from('hello world')
  await core.downloadStream({
    urls: ['https://cdn1/v.m4s'], outPath: out, referer: 'x',
    onProgress: p => progs.push(p),
    get: mockGet(() => ({ status: 200, headers: { 'content-length': String(data.length) }, chunks: [data] })),
  })
  const last = progs[progs.length - 1]
  assert.ok(last != null)
  assert.equal(last.percent, 100)
  assert.equal(last.total, data.length)
})

test('downloadStream：响应字节数少于声明大小 → 切下一个节点重下整份', async () => {
  const out = path.join(tmp, 'dl-short.mp4')
  const diag = []
  const full = Buffer.from('hello world')
  const get = mockGet(url => {
    if (url.includes('cdn1')) {
      return { status: 200, headers: { 'content-length': String(full.length) }, chunks: [full.subarray(0, 5)] }
    }
    return { status: 200, headers: { 'content-length': String(full.length) }, chunks: [full] }
  })
  await core.downloadStream({
    urls: ['https://cdn1/v.m4s', 'https://cdn2/v.m4s'], outPath: out, referer: 'x',
    onDiag: t => diag.push(t), get,
  })
  assert.equal(fs.readFileSync(out, 'utf8'), 'hello world')
  assert.ok(diag.some(t => t.includes('下载不完整')), JSON.stringify(diag))
})

test('downloadStream：所有节点都收不全 → 报下载不完整，不交付半截文件', async () => {
  const out = path.join(tmp, 'dl-short-all.mp4')
  const full = Buffer.from('hello world')
  const get = mockGet(() => ({ status: 200, headers: { 'content-length': String(full.length) }, chunks: [full.subarray(0, 5)] }))
  await assert.rejects(
    core.downloadStream({ urls: ['https://cdn1/v.m4s', 'https://cdn2/v.m4s'], outPath: out, referer: 'x', get }),
    /下载不完整/
  )
})

test('downloadStream：长时间零字节(stall)才切换节点（慢速不再触发切换）', async () => {
  const out = path.join(tmp, 'dl-stall.mp4')
  const diag = []
  const get = mockGet(url => {
    if (url.includes('cdn1')) return { status: 200, chunks: [], noEnd: true }   // 假死节点：连接着但零字节
    return { status: 200, chunks: [Buffer.from('ok from cdn2')] }
  })
  await core.downloadStream({ urls: ['https://cdn1/v.m4s', 'https://cdn2/v.m4s'], outPath: out, referer: 'x', stallMs: 60, onDiag: t => diag.push(t), get })
  assert.equal(fs.readFileSync(out, 'utf8'), 'ok from cdn2')
  assert.ok(diag.some(t => t.includes('长时间无数据')), JSON.stringify(diag))
})

// ---------- 裁切/合并参数构造（bug #5 修复的关键：无输入级 -to）----------

test('buildTrimArgs：copy 用 -ss -t 且无输入级 -to；reencode 帧精确；faststart 按时长门控', () => {
  const copy = core.buildTrimArgs({ mode: 'copy', inPath: 'in.mp4', outPath: 'out.mp4', start: 10, end: 80 })
  assert.deepEqual(copy.slice(0, 7), ['-y', '-ss', '10', '-i', 'in.mp4', '-t', '70'])
  assert.ok(!copy.includes('-to'), 'copy 路径不得有 -to（输入级 -to 是长视频 bug 温床）')
  assert.ok(copy.includes('-c') && copy.includes('copy'))
  assert.ok(copy.includes('+faststart'), '短片段保留 +faststart')

  const re = core.buildTrimArgs({ mode: 'reencode', inPath: 'in.mp4', outPath: 'out.mp4', start: 10, end: 80, crf: 23 })
  assert.deepEqual(re.slice(0, 7), ['-y', '-i', 'in.mp4', '-ss', '10', '-to', '80'])
  assert.ok(re.includes('-c:v') && re.includes('libx264') && re.includes('-crf'))

  const big = core.buildTrimArgs({ mode: 'copy', inPath: 'in.mp4', outPath: 'out.mp4', start: 0, end: 4000, faststartMaxSec: 1800 })
  assert.ok(!big.includes('+faststart'), '超长片段省略 +faststart（避免超大 copy 输出 moov 回写失败）')
})

test('buildMergeArgs：copy 拼接与重编码拼接', () => {
  const c = core.buildMergeArgs({ mode: 'copy', listPath: 'l.txt', outPath: 'm.mp4', faststart: true })
  assert.deepEqual(c, ['-y', '-f', 'concat', '-safe', '0', '-i', 'l.txt', '-c', 'copy', '-movflags', '+faststart', 'm.mp4'])
  const r = core.buildMergeArgs({ mode: 'reencode', listPath: 'l.txt', outPath: 'm.mp4', crf: 28 })
  assert.ok(r.includes('libx264') && r.includes('28'))
  assert.deepEqual(r.slice(0, 6), ['-y', '-f', 'concat', '-safe', '0', '-i'])
})

// ---------- 真实 ffmpeg 集成（无 ffmpeg 环境自动跳过）----------

test('trimVideo：真实 ffmpeg 裁切（copy 优先 + 校验），时长正确', { skip: !hasFfmpeg }, async () => {
  const src = path.join(tmp, 'src.mp4')
  const r = spawnSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'testsrc2=size=64x64:rate=10', '-t', '3', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', src], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr || 'ffmpeg 生成源失败')
  const out = path.join(tmp, 'clip.mp4')
  const res = await core.trimVideo({ inPath: src, outPath: out, start: 0.5, end: 2.5, crf: null, totalMs: 2000 })
  assert.ok(res.mode === 'copy' || res.mode === 'reencode', `mode=${res.mode}`)
  const dur = await core.probeDuration(out)
  assert.ok(dur !== null && Math.abs(dur - 2) <= 0.5, `dur=${dur}`)
})

test('mergeSegments：真实 ffmpeg 拼接两段，总时长正确', { skip: !hasFfmpeg }, async () => {
  const src = path.join(tmp, 'src2.mp4')
  spawnSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'testsrc2=size=64x64:rate=10', '-t', '3', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', src], { encoding: 'utf8' })
  const p1 = path.join(tmp, 'a.mp4'), p2 = path.join(tmp, 'b.mp4')
  await core.trimVideo({ inPath: src, outPath: p1, start: 0, end: 1, crf: null })
  await core.trimVideo({ inPath: src, outPath: p2, start: 1, end: 2, crf: null })
  const out = path.join(tmp, 'merged.mp4')
  const res = await core.mergeSegments({ files: [p1, p2], outPath: out, expectedSec: 2 })
  assert.ok(res.mode === 'copy' || res.mode === 'reencode', `mode=${res.mode}`)
  const dur = await core.probeDuration(out)
  assert.ok(dur !== null && Math.abs(dur - 2) <= 0.5, `dur=${dur}`)
})

// ---------- 视频缓存 / 文献笔记 / AI 直读（F1-F4 纯函数）----------

test('cacheKey：BV + cid + 清晰度 组合键', () => {
  assert.equal(core.cacheKey('BV1GJ411x7h7', 1001, 1080), 'BV1GJ411x7h7_1001_1080')
})

test('getCacheDir / cachePath：默认临时目录，设置覆盖', () => {
  assert.ok(core.getCacheDir({}).includes('bili-dl-cache'))
  assert.equal(core.getCacheDir({ cacheDir: 'D:/my-cache' }), 'D:/my-cache')
  assert.equal(core.cachePath({ cacheDir: 'D:/my-cache' }, 'k1'), path.join('D:/my-cache', 'k1.mp4'))
})

test('cleanupCache：只删超期原件，保留新文件；目录不存在返回 0', () => {
  const dir = path.join(tmp, 'cache')
  fs.mkdirSync(dir, { recursive: true })
  const oldF = path.join(dir, 'old.mp4'), fresh = path.join(dir, 'fresh.mp4')
  fs.writeFileSync(oldF, 'x'); fs.writeFileSync(fresh, 'x')
  const now = Date.now()
  fs.utimesSync(oldF, new Date(now - 8 * 86400000), new Date(now - 8 * 86400000))
  fs.utimesSync(fresh, new Date(now), new Date(now))
  assert.equal(core.cleanupCache({ cacheDir: dir, cacheRetentionDays: 7 }, now), 1)
  assert.ok(!fs.existsSync(oldF))
  assert.ok(fs.existsSync(fresh))
  assert.equal(core.cleanupCache({ cacheDir: path.join(tmp, 'no-such-dir') }), 0)
})

// ---------- parseTranscriptUnits（转写协议）----------

test('parseTranscriptUnits：同文件多行聚合 + 文件结束空哨兵（逐段转录协议，ticket 117）', () => {
  const units = core.parseTranscriptUnits([
    '\x1eC:\\a.mp4\x1f第一段文本\x1f',
    '\x1eC:\\a.mp4\x1f第二段文本\x1f',
    '\x1eC:\\a.mp4\x1f\x1f',                  // 完成哨兵：不计文本、不新增条目
    '前导噪声行',
    '',
    '\x1eC:\\b.mp4\x1f第三段文本\x1f',
    '\x1eD:\\c.mp4\x1f\x1f',                  // 仅哨兵（整文件无文本）→ 不产生条目
    '\x1eC:\\b.mp4\x1f\x1f',
  ].join('\n'))
  assert.equal(units.length, 2)
  assert.equal(units[0].file, 'C:\\a.mp4')
  assert.equal(units[0].text, '第一段文本 第二段文本')
  assert.equal(units[1].file, 'C:\\b.mp4')
  assert.equal(units[1].text, '第三段文本')
  assert.deepEqual(core.parseTranscriptUnits(''), [])
  assert.deepEqual(core.parseTranscriptUnits('abc\n'), [])
})

// ---------- 转写引擎二选一（issue 444）----------

test('内嵌转写脚本双引擎：SenseVoice 分支用 funasr 并清洗富标签；faster-whisper 脚本保持原样', () => {
  // SenseVoice 内嵌代码：funasr AutoModel、模型固定 iic/SenseVoiceSmall、disable_update、CPU
  assert.match(core.PY_TRANSCRIBE_SENSEVOICE, /from funasr import AutoModel/)
  assert.match(core.PY_TRANSCRIBE_SENSEVOICE, /iic\/SenseVoiceSmall/)
  assert.match(core.PY_TRANSCRIBE_SENSEVOICE, /disable_update=True/)
  assert.match(core.PY_TRANSCRIBE_SENSEVOICE, /device='cpu'/)
  // 富标签清洗：<|zh|><|NEUTRAL|> 等语言/情感/事件标记经 re.sub 剔除再输出
  const cleanLine = core.PY_TRANSCRIBE_SENSEVOICE.split('\n').find(l => l.includes('re.sub'))
  assert.ok(cleanLine, 'SenseVoice 脚本应含 re.sub 清洗行')
  assert.ok(cleanLine.includes('<\\|[^>]*\\|>'), `清洗正则应对准 <|...|> 形态：${cleanLine}`)
  assert.doesNotMatch(core.PY_TRANSCRIBE_SENSEVOICE, /faster_whisper/)
  // 交付协议两引擎一致（单元分隔符 + 完成哨兵——模板字面量里的 \x1e/\x1f 转义序列）
  assert.match(core.PY_TRANSCRIBE_SENSEVOICE, /\\x1e/)
  assert.match(core.PY_TRANSCRIBE_SENSEVOICE, /\\x1f/)
  // faster-whisper 脚本原样保留（引擎二选一不改动既有分支）
  assert.match(core.PY_TRANSCRIBE, /from faster_whisper import WhisperModel/)
  assert.doesNotMatch(core.PY_TRANSCRIBE, /funasr/)
})

test('resolveEngine：引擎归一——仅 faster-whisper 字面量走 whisper，其余（含留空/未知）一律 sensevoice', () => {
  assert.equal(core.resolveEngine('faster-whisper'), 'faster-whisper')
  assert.equal(core.resolveEngine(' faster-whisper '), 'faster-whisper')
  assert.equal(core.resolveEngine(''), 'sensevoice')
  assert.equal(core.resolveEngine(undefined), 'sensevoice')
  assert.equal(core.resolveEngine('sensevoice'), 'sensevoice')
  assert.equal(core.resolveEngine('whisperx'), 'sensevoice')
})

// ---------- issue #6：转写子进程按设置找 ffmpeg + 转写异常不再被吞 ----------

const pyExe = (() => {
  for (const exe of ['python', 'py']) {
    try { if (spawnSync(exe, ['--version']).status === 0) return exe } catch {}
  }
  return ''
})()

/** 假 funasr 模块（靠 PYTHONPATH 注入）：generate 把子进程 PATH 写到 FAKE_FUNASR_MARK；FAIL_FUNASR=1 时抛 ValueError，其余非空值模拟 RuntimeError */
function writeFakeFunasr(dir) {
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'funasr.py'), [
    'import os',
    'class AutoModel:',
    '    def __init__(self, *a, **kw): pass',
    '    def generate(self, input, language="zh", use_itn=True):',
    '        if os.environ.get("FAIL_FUNASR"):',
    // 模拟 funasr 的 tqdm：报错前后都会往 stderr 刷进度条（不带换行 / 退出时补一帧）
    '            import atexit, sys',
    '            sys.stderr.write("\\r  0%|          | 0/1 [00:00<?, ?it/s]")',
    '            atexit.register(lambda: sys.stderr.write("\\r  0%|          | 0/1 [00:00<?, ?it/s]\\r\\n"))',
    '            if os.environ["FAIL_FUNASR"] != "1":',
    '                raise RuntimeError(os.environ["FAIL_FUNASR"])',
    '            raise ValueError("boom")',
    '        with open(os.environ["FAKE_FUNASR_MARK"], "w", encoding="utf-8") as f:',
    '            f.write(os.environ.get("PATH", ""))',
    '        return [{"text": "<|zh|><|NEUTRAL|>你好世界"}]',
  ].join('\n'), 'utf8')
}

function withPythonEnv(d, fn) {
  const saved = { PYTHONPATH: process.env.PYTHONPATH, FAKE_FUNASR_MARK: process.env.FAKE_FUNASR_MARK, FAIL_FUNASR: process.env.FAIL_FUNASR }
  process.env.PYTHONPATH = path.join(d, 'py')
  process.env.FAKE_FUNASR_MARK = path.join(d, 'child-path.txt')
  delete process.env.FAIL_FUNASR
  return Promise.resolve().then(() => fn()).finally(() => {
    for (const k of Object.keys(saved)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k] }
  })
}

test('runPython：把设置里 ffmpeg 所在目录前插进 python 子进程 PATH（issue #6）', { skip: !pyExe }, async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bili-ffpath-'))
  const ffDir = path.join(d, 'ffmpeg bin')
  fs.mkdirSync(ffDir, { recursive: true })
  const ff = path.join(ffDir, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg')
  fs.writeFileSync(ff, 'x')
  writeFakeFunasr(path.join(d, 'py'))
  await withPythonEnv(d, async () => {
    let out = ''
    await core.runPython({ py: pyExe, engine: 'sensevoice', args: ['m', 'a.mp4'], onChunk: s => (out += s), modelsDir: '', ffmpeg: ff })
    assert.match(out, /你好世界/)
    const childPath = fs.readFileSync(path.join(d, 'child-path.txt'), 'utf8')
    assert.ok(childPath.startsWith(ffDir + path.delimiter), childPath.slice(0, 200))
  })
})

test('runPython：SenseVoice 转写出错不再吞掉 → 报「转写失败：<异常类型>: <消息>」（issue #6）', { skip: !pyExe }, async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bili-fferr-'))
  writeFakeFunasr(path.join(d, 'py'))
  await withPythonEnv(d, async () => {
    process.env.FAIL_FUNASR = '1'
    await assert.rejects(
      () => core.runPython({ py: pyExe, engine: 'sensevoice', args: ['m', 'a.mp4'], onChunk: () => {}, modelsDir: '', ffmpeg: '' }),
      /转写失败：ValueError: boom/,
    )
  })
})

test('runPython：funasr 的 tqdm 进度条盖不住「转写失败」原因（issue #6）', { skip: !pyExe }, async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bili-fftqdm-'))
  writeFakeFunasr(path.join(d, 'py'))
  await withPythonEnv(d, async () => {
    process.env.FAIL_FUNASR = '1'
    await assert.rejects(
      () => core.runPython({ py: pyExe, engine: 'sensevoice', args: ['m', 'a.mp4'], onChunk: () => {}, modelsDir: '', ffmpeg: '' }),
      err => err.message === '转写失败：ValueError: boom',
    )
  })
})

test('runPython：FFmpeg 多行解码错误显示原因，不带版本、路径或媒体元数据', { skip: !pyExe }, async t => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bili-ffdecode-'))
  t.after(() => fs.rmSync(d, { recursive: true, force: true }))
  writeFakeFunasr(path.join(d, 'py'))
  await withPythonEnv(d, async () => {
    const run = () => core.runPython({ py: pyExe, engine: 'sensevoice', args: ['m', 'a.mp4'] })
    const header = 'Failed to load audio: ffmpeg version 7.1\r\n  title: private\r\n'
    const reason = '转写失败：RuntimeError: FFmpeg 解码失败，请检查源文件及格式'
    process.env.FAIL_FUNASR = header + 'Error opening input files: Invalid data found when processing input\r\n'
    await assert.rejects(run, { message: reason + '（Invalid data found when processing input）' })
    process.env.FAIL_FUNASR = header + 'Error opening input file /private/a.mp4.'
    await assert.rejects(run, { message: reason })
  })
})
