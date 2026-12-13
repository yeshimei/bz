#!/usr/bin/env node
/**
 * <工具名> —— 工具坞外壳（契约 v2），调用一个独立的 node 库
 *
 * 分工：
 *   本文件   只做四件事：收参数、调库、把库的回调翻成协议行、记账与心跳
 *   库       真正的业务，独立 node 项目，自己能装依赖、能 npm publish、能单独跑
 *
 * 这个文件里**不出现任何业务逻辑**。库坏了、换版本、换语言重写，这里都不用动。
 *
 * 依赖三级解析、Windows 坑、验收清单：技能目录 references/nodejs-lib.md
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ID = 'my-tool'; // ← 与 manifest.json 的 id 逐字一致
const DIR = path.dirname(fileURLToPath(import.meta.url));

/**
 * 库入口：真实路径，不是包名。
 * 默认按相对位置算（库放 CONFIG/SCRIPTS/NodeJs/，外壳放 CONFIG/SCRIPTS/DockTools/，
 * 整包搬家不用改代码）；位置对不上就设环境变量指过去。
 */
const LIB_ENTRY = process.env.MY_TOOL_LIB ?? path.resolve(DIR, '../../NodeJs/my-tool/index.mjs');

/** bz 十分钟硬杀，留 1.5 分钟收尾 */
const BUDGET_MS = 8.5 * 60 * 1000;

// ==================== 环境 ====================

const RUN_ID = process.env.BZ_DOCK_RUN_ID || `local-${Date.now().toString(36)}-${process.pid}`;
const TRIGGER = process.env.BZ_DOCK_TRIGGER === 'auto' ? 'auto' : 'manual';
const RUNS_FILE = process.env.BZ_DOCK_RUNS_FILE || path.join(DIR, 'runs.jsonl');
const HEARTBEAT_FILE = process.env.BZ_DOCK_HEARTBEAT_FILE || path.join(DIR, 'heartbeat.json');

// ==================== 参数 ====================

/**
 * bz 传 `--<key>=值`，key 逐字（下划线不会变连字符）。这里同时收两种写法。
 * secret 不在命令行，从 BZ_DOCK_SECRET_<KEY> 读。
 * 注意：manifest 的 `default` 不会自动下发，所以下面 SECOND_ARG 这种兜底必须有。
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
      } else out[key] = true;
    } else out[key] = m[2];
  }
  for (const [k, v] of Object.entries(process.env)) {
    if (k.startsWith('BZ_DOCK_SECRET_')) out[norm(k.slice('BZ_DOCK_SECRET_'.length))] = v;
  }
  return out;
}

const P = readParams(process.argv.slice(2));
const str = (k) => (P[k] === undefined || P[k] === true ? '' : String(P[k]));
const bool = (k) => P[k] === true || P[k] === 'true' || P[k] === '1';
const num = (k, dflt) => (P[k] === undefined ? dflt : Number(P[k]) || 0);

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

// ==================== 记录 ====================

function writeRun(rec) {
  try {
    fs.mkdirSync(path.dirname(RUNS_FILE), { recursive: true });
    fs.appendFileSync(RUNS_FILE, JSON.stringify({ ...rec, runId: RUN_ID, tool: ID }) + '\n');
    const lines = fs.readFileSync(RUNS_FILE, 'utf8').split('\n').filter(Boolean);
    if (lines.length > 200) {
      const tmp = `${RUNS_FILE}.${process.pid}.trim.tmp`;
      fs.writeFileSync(tmp, lines.slice(-200).join('\n') + '\n');
      fs.renameSync(tmp, RUNS_FILE);
    }
  } catch {
    /* 记账失败不该让工具崩掉 */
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
    /* 写不进去不影响干活 */
  }
}

const beatTimer = setInterval(() => beat(), 5000);
beatTimer.unref?.();
process.on('exit', () => clearInterval(beatTimer));

// ==================== 调库 ====================

const started = new Date();

async function work() {
  // ① 加载库。路径失效必须说清怎么改，不能只说「加载失败」
  let lib;
  try {
    lib = await import(pathToFileURL(LIB_ENTRY).href);
  } catch (e) {
    step(`找不到库：${LIB_ENTRY}`);
    step('改 adapter 顶部的 LIB_ENTRY，或设环境变量 <TOOL>_LIB 指到库入口');
    return {
      status: 'failed',
      exitCode: 1,
      message: '库没找到',
      error: { kind: 'config', detail: String(e?.message ?? e).slice(-500) },
    };
  }

  const ac = new AbortController();
  const killTimer = setTimeout(() => ac.abort(new Error('预算用完')), BUDGET_MS);
  killTimer.unref?.();

  try {
    const summary = await lib.run(
      {
        // 参数 → 库 options。库不认识 bz，这里也只给业务值
        inputDir: str('input_dir'),
        outputDir: str('output_dir'),
        limit: num('limit', 20),
        dryRun: bool('dry_run'),
        stateFile: path.join(DIR, 'state.json'),
        budgetMs: BUDGET_MS,
        signal: ac.signal,
        // ② 库的回调 → 协议行。库本身一行都不敢往 stdout 写
        onStep: (t) => step(t),
        onProgress: (phase, done, total) => say.p(`${phase} ${done}/${total}`, total ? Math.round((done / total) * 100) : 0),
      },
      { check: bool('check') || bool('doctor') }, // 体检模式：不出图、不写 state
    );

    say.info(summary);
    const partial = summary?.remaining > 0;
    say.result(summary);
    return {
      status: 'ok',
      exitCode: 0,
      message: partial ? `跑完了，还剩 ${summary.remaining} 件留给下次` : String(summary?.message ?? '跑完了'),
      metrics: summary?.metrics,
    };
  } catch (e) {
    if (ac.signal.aborted) {
      return { status: 'timeout', exitCode: 1, message: '到预算时间，未跑完', error: { kind: 'timeout', detail: '下次接着跑' } };
    }
    say.step(`失败：${e?.message ?? e}`, 'fail');
    return {
      status: 'failed',
      exitCode: 1,
      message: String(e?.message ?? e).slice(0, 200),
      error: { kind: e?.kind ?? 'unknown', detail: String(e?.stack ?? e).slice(-1500) },
    };
  } finally {
    clearTimeout(killTimer);
  }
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

work()
  .then((rec) => {
    finish(rec);
    // 不用 process.exit()：stdout 走管道是异步的，立刻退会截断最后几行
    process.exitCode = rec.exitCode ?? (rec.status === 'ok' ? 0 : 1);
  })
  .catch((e) => {
    finish({
      status: 'failed',
      exitCode: 1,
      message: '外壳自己崩了',
      error: { kind: 'unknown', detail: String(e?.stack ?? e).slice(-2048) },
    });
    process.stderr.write(String(e?.stack ?? e).slice(-2048) + '\n');
    process.exitCode = 1;
  });
