/**
 * 备忘录跨插件门面（2026-12-26）：给 bz home 工作台等联动方用的快捷读写。
 * 与面板内操作走同一份 MemoData 落盘与同一套 UI 刷新（面板开着时即时重读重渲），
 * 事件与会话语义与面板内一致：added / completed / restored / deleted。
 */
import type { App } from 'obsidian';
import moment from 'moment';
import { tryGetSettings } from '../core/settings-provider';
import { extractUrlAndDisplay, generateId } from '../core/utils';
import { emitDomainEvent } from '../core/domain-bus';
import { broadcastExternalChange } from '../core/external-change';
import { MemoData } from './data';
import type { MemoItem } from './types';
import { ensureMemo, reloadMemoView } from './ui';

export const MEMO_TITLE_MAX = 200;

/** 组装一条新备忘录（纯函数，便于单测） */
export function composeMemoItem(
  text: string,
  scene: string,
  priority: 'important' | 'minor',
  created: string,
  id: string,
): MemoItem {
  const title = String(text ?? '').trim().slice(0, MEMO_TITLE_MAX);
  const { url } = extractUrlAndDisplay(title);
  return {
    id,
    title,
    scene,
    priority,
    created,
    completed: null,
    due: null,
    notePath: null,
    notePosition: null,
    scriptName: null,
    courseName: null,
    coursePath: null,
    linkedNote: null,
    url,
  };
}

function initMemo(app: App): void {
  MemoData.init(tryGetSettings() ?? ({} as Parameters<typeof MemoData.init>[0]));
  ensureMemo(app);
}

function afterWrite(): Promise<void> {
  broadcastExternalChange('bz', 'memo');
  return reloadMemoView();
}

/** 读全部备忘录（含已完成） */
export async function memoApiList(app: App): Promise<MemoItem[]> {
  initMemo(app);
  return MemoData.loadItems();
}

/** 快捷新增一条备忘录（空标题拒收，返回 null）；场景缺省走设置默认场景 */
export async function memoApiAdd(app: App, text: string, scene?: string, due?: string): Promise<MemoItem | null> {
  const title = String(text ?? '').trim();
  if (!title) return null;
  initMemo(app);
  const scenes = MemoData.getScenarios();
  const settings = (tryGetSettings() ?? {}) as { memoDefaultScene?: string; memoDefaultPriority?: string };
  const wanted = scene && scenes.includes(scene) ? scene : '';
  const fallback = settings.memoDefaultScene && scenes.includes(settings.memoDefaultScene)
    ? settings.memoDefaultScene
    : (scenes[0] ?? '工作');
  const priority = settings.memoDefaultPriority === 'important' ? 'important' : 'minor';
  const item = composeMemoItem(
    title,
    wanted || fallback,
    priority,
    moment().format('YYYY-MM-DD HH:mm:ss'),
    generateId(),
  );
  /* 可选到期日（bz home 待办卡传入）：合法日期才写入，非法忽略 */
  const dueOk = typeof due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : '';
  if (dueOk) item.due = dueOk;
  await MemoData.addItem(item);
  emitDomainEvent('memo', { kind: 'added', title: item.title, scene: item.scene, priority: item.priority, due: item.due });
  await afterWrite();
  return item;
}

/** 完成 / 恢复一条备忘录；条目不存在返回 false */
export async function memoApiToggle(app: App, id: string, done: boolean): Promise<boolean> {
  const key = String(id ?? '').trim();
  if (!key) return false;
  initMemo(app);
  try {
    if (done) await MemoData.completeItem(key);
    else await MemoData.updateItem(key, { completed: null });
  } catch {
    return false;
  }
  emitDomainEvent('memo', { kind: done ? 'completed' : 'restored', id: key });
  await afterWrite();
  return true;
}

/** 删除一条备忘录；不存在返回 false */
export async function memoApiRemove(app: App, id: string): Promise<boolean> {
  const key = String(id ?? '').trim();
  if (!key) return false;
  initMemo(app);
  const idx = await MemoData.deleteItem(key);
  if (idx < 0) return false;
  emitDomainEvent('memo', { kind: 'deleted', id: key });
  await afterWrite();
  return true;
}
