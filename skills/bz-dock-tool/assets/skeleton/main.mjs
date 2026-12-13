#!/usr/bin/env node
/**
 * <工具名> —— 工具坞外部脚本（契约 v2）
 *
 * 元数据（标题 / 描述 / 参数表 / 默认规则 / 启动命令）在同目录的 manifest.json，
 * 本脚本只干活。改元数据改那个文件。
 *
 * 依赖：零（Node 18+，用内置 fetch）。
 * 契约：bz 仓库 docs/dock-tool-guide.md
 *
 * 骨架已经做全的五件事：
 *   ① 收参数（含 secret 走环境变量）
 *   ② 往 stdout 说四行协议
 *   ③ 往 runs.jsonl **追加**一条记录（带 bz 注入的 runId）
 *   ④ 每 5 秒盖心跳
 *   ⑤ 用 process.exitCode 收尾
 * 你只需要替换「干活」那一段。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ID = 'my-tool'; // ← 必须与 manifest.json 的 id 逐字一致
const DIR = path.dirname(fileURLToPath(import.meta.url));

// ==================== 环境 ====================

/**
 * 工单号：**bz 生成并注入，原样写进记录**。对账靠它，不靠时间。
 * 命令行手工跑没有这个变量，就自己造一个（`local-` 前缀一眼看出是手跑的）。
 */
const RUN_ID = process.env.BZ_DOCK_RUN_ID || `local-${Date.now().toString(36)}-${process.pid}`;
/** 谁拉起的：只有值为 'auto' 才算自动，别自己猜 */
const TRIGGER = process.env.BZ_DOCK_TRIGGER === 'auto' ? 'auto' : 'manual';
/** 记录与心跳：bz 注入绝对路径；命令行手跑退回同目录 */
const RUNS_FILE = process.env.BZ_DOCK_RUNS_FILE || path.join(DIR, 'runs.jsonl');
const HEARTBEAT_FILE = process.env.BZ_DOCK_HEARTBEAT_FILE || path.join(DIR, 'heartbeat.json');

// ==================== 参数 ====================

/**
 * bz 下发的参数名就是 manifest 里的 key 逐字（`user_id` → `--user_id=`，下划线不会变连字符）。
 * 人手自测习惯写连字符 —— 这里把 `-` 与 `_` 归一化，两种都收，
 * 免得「命令行全绿、面板一点就配置错误」。
 *
 * `secret` 类型**不在命令行里**，从 `BZ_DOCK_SECRET_<KEY>` 读（命令行人人可见）。
 */
function readParams(argv) {
  const norm = (k) => k.replace(/-/g, '_').toLowerCase();
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const m = /^--([^=]+)(?:=(.*))?$/.exec(argv[i]);
    if (!m) continue;
    const key = norm(m[1]);
    if (m[2] === undefined) {
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        out[key] = next;
        i += 1;
      } else {
        out[key] = true;
      }
    } else {
      out[key] = m[2];
    }
  }
  for (const [k, v] of Object.entries(process.env)) {
    if (!k.startsWith('BZ_DOCK_SECRET_')) continue;
    out[norm(k.slice('BZ_DOCK_SECRET_'.length))] = v;
  }
  return out;
}

const P = readParams(process.argv.slice(2));
const arg = (k) => {
  const v = P[k];
  return v === undefined || v === true ? '' : String(v);
};

// ==================== 说话 ====================

const say = {
  step: (t) => process.stdout.write(`[bz-step] ${t}\n`),
  p: (phase, pct) => process.stdout.write(`[bz-p] ${JSON.stringify({ phase, pct })}\n`),
  info: (d) => process.stdout.write(`[bz-info] ${JSON.stringify(d)}\n`),
  result: (d) => process.stdout.write(`[bz-result] ${JSON.stringify(d)}\n`),
};

const steps = [];
function step(text, status = 'ok') {
  steps.push({ text, at: new Date().toISOString(), status });
  say.step(text);
  beat(text);
}

// ==================== 记录（追加，不重写） ====================

function writeRun(rec) {
  fs.mkdirSync(path.dirname(RUNS_FILE), { recursive: true });
  fs.appendFileSync(RUNS_FILE, JSON.stringify({ ...rec, runId: RUN_ID, tool: ID }) + '\n');
  trimRuns();
}

/** 自己裁到 200 行（bz 只读不删） */
function trimRuns() {
  try {
    const lines = fs.readFileSync(RUNS_FILE, 'utf8').split('\n').filter(Boolean);
    if (lines.length <= 200) return;
    const tmp = `${RUNS_FILE}.${process.pid}.trim.tmp`;
    fs.writeFileSync(tmp, lines.slice(-200).join('\n') + '\n');
    fs.renameSync(tmp, RUNS_FILE);
  } catch {
    /* 裁不动就留着 */
  }
}

/** 读全部记录（展示板或「和上次比」用得到） */
function readRuns() {
  try {
    return fs
      .readFileSync(RUNS_FILE, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        try {
          return JSON.parse(l);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

// ==================== 心跳 ====================

let lastStep = '';
function beat(text) {
  if (text) lastStep = text;
  try {
    fs.writeFileSync(
      HEARTBEAT_FILE,
      JSON.stringify({ runId: RUN_ID, at: new Date().toISOString(), step: lastStep }),
    );
  } catch {
    /* 心跳写不进去不影响干活 */
  }
}

const beatTimer = setInterval(() => beat(), 5000);
beatTimer.unref?.();
process.on('exit', () => {
  try {
    clearInterval(beatTimer);
  } catch {
    /* 退出路径不抛 */
  }
});

// ==================== 干活 ====================

const started = new Date();

async function work() {
  step('开始');

  // TODO: 在这里写你的事。示例：
  //
  //   const res = await fetch('https://example.com/api', {
  //     headers: { Cookie: arg('cookie') },
  //   });
  //   if (res.status === 401) {
  //     return {
  //       status: 'failed',
  //       exitCode: 1,
  //       message: '凭据过期',
  //       error: { kind: 'auth', detail: '接口返回 401' },
  //     };
  //   }
  //   say.info({ 条数: 3 });
  //   say.result({ ok: true });

  return { status: 'ok', exitCode: 0, message: '跑完了', result: { ok: true } };
}

// ==================== 收尾 ====================

function finish(rec) {
  const done = new Date();
  writeRun({
    trigger: TRIGGER,
    steps,
    startedAt: started.toISOString(),
    finishedAt: done.toISOString(),
    durationMs: done - started,
    ...rec,
  });
  beat('已结束');
}

function die(rec, errOut) {
  finish(rec);
  if (errOut) process.stderr.write(String(errOut).slice(-2048) + '\n');
  // 不用 process.exit()：stdout 走管道是异步的，立刻退会截断最后几行
  process.exitCode = rec.status === 'ok' ? 0 : 1;
}

work()
  .then((rec) => {
    finish(rec);
    process.exitCode = rec.exitCode ?? (rec.status === 'ok' ? 0 : 1);
  })
  .catch((e) => {
    die(
      {
        status: 'failed',
        exitCode: 1,
        message: '脚本自己崩了',
        error: { kind: 'unknown', detail: '见 stderr', stderr: String(e?.stack ?? e).slice(-2048) },
      },
      e?.stack ?? e,
    );
  });
