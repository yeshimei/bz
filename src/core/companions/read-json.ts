/**
 * 配套插件探测共用的 JSON 读取（core/companions/read-json.ts）。
 *
 * 读盘走 core/storage 的问盘助手（ADR-0289）：路径可能是点前缀目录，vault 索引会漏。
 * 探测只读不写，读不到 / 解析失败一律返回 null，绝不抛错。
 */
import type { App } from 'obsidian';
import { diskReadText } from '../storage';

/** 读一个 vault 相对路径的 JSON；读不到 / 解析失败一律 null（探测不该抛） */
export async function readJson(app: App, path: string): Promise<unknown> {
  try {
    const raw = await diskReadText(app, path);
    if (typeof raw !== 'string' || !raw.trim()) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** 同上，但只认顶层是普通对象的情况（数组 / 标量 / 读失败一律 null） */
export async function readJsonObject(app: App, path: string): Promise<Record<string, unknown> | null> {
  const parsed = await readJson(app, path);
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : null;
}
