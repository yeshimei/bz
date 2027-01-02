/**
 * 条目级动作 helper（issue 256 随写链路迁入；仅保留宿主仍在用的三件：
 * 跳原文 / 复制双链 / 删除确认。旧编辑面板专属的插卡/滚动/筛选随域退役）。
 * 删除确认分流（ADR-0017）：加密条目永久销毁保险箱密文；普通条目走写层守卫删除。
 * 动作结果经域事件通知宿主（墙），跳转/复制后的面板关闭由调用方负责。
 */
import { notice } from '../../core/notice';
import { openFlowDialog } from '../../core/flow-dialog';
import { getApp } from '../../core/app';
import { emitDomainEvent } from '../../core/domain-bus';
import { stripMdExt } from '../../core/utils';
import { isUnparsedRefusal, isDiaryReadFailure, removeDiaryEntries } from '../store';
import { deleteEncryptedEntry } from '../encrypt';
import type { DiaryEntryLocator } from './dialogs';
import { buildLocatorPredicateFor } from './locator';
import { t } from '../../i18n';

/** 条目锚点面：filename（日期串或完整路径）或 filePath（完整路径）二选一；
 *  day 格式一天多块共用 filePath，lineNumber 是块头行号（跳转滚行依据） */
export interface DiaryAnchorRef {
  filename: string;
  /** 完整 vault 路径（条目文件定位依据） */
  filePath?: string;
  emoji: string;
  time: string;
  /** 旧日期文件里的块头行号（0-based）；entry 格式恒 0/缺省 */
  lineNumber?: number;
}

/** 条目所在 md 文件路径（条目文件化后 filePath 恒为完整 vault 路径，filename 兼容兜底；
 *  A4（review-deep 架）：v2「日期.md」拼装兜底退役——ADR-0131 契约外格式知识泄漏面，
 *  两者皆缺的异常条目返回 null，由调用方显式报「找不到原文」，不拼幽灵路径） */
function diaryEntryFilePath(entry: DiaryAnchorRef): string | null {
  return entry.filePath || entry.filename || null;
}

/** 跳转日记条目原文：entry 格式直接打开文件；day 格式打开日期文件后滚到该块头 */
export async function jumpToDiaryEntry(entry: DiaryAnchorRef): Promise<void> {
  const filePath = diaryEntryFilePath(entry);
  if (!filePath) {
    notice(t('找不到原文'), 'error');
    return;
  }

  // 检查文件是否存在
  const file = getApp().vault.getAbstractFileByPath(filePath) as any;
  if (!file) {
    notice(t('找不到日记文件'));
    return;
  }

  await getApp().workspace.openLinkText(stripMdExt(filePath), '', false, { active: true });

  // 旧日期文件一天多块：视图就绪后把光标/视口落到该块头（新格式 line 恒 0，不进这里）
  const line = Number(entry.lineNumber ?? 0);
  if (line > 0) {
    setTimeout(() => {
      try {
        const editor = (getApp().workspace as any).activeEditor?.editor;
        if (!editor) return;
        editor.setCursor({ line, ch: 0 });
        editor.scrollIntoView({ from: { line, ch: 0 }, to: { line, ch: 0 } }, true);
      } catch (e) {
        /* 视图未就绪/宿主能力缺失：只开文件，不滚行 */
      }
    }, 30);
  }
}

/** 复制日记条目的双链引用（`[[条目文件路径不带扩展名]]`） */
export async function copyDiaryLink(entry: DiaryAnchorRef): Promise<void> {
  const filePath = diaryEntryFilePath(entry);
  if (!filePath) {
    notice(t('找不到原文，无法复制双链'), 'error');
    return;
  }
  const link = `[[${stripMdExt(filePath)}]]`;
  await navigator.clipboard.writeText(link);
  notice(t('已复制双链引用：{link}', { link }), 'success');
}

/**
 * 删除确认弹窗（原 entries.showConfirm；加密分支永久销毁密文，普通分支走写层守卫删除）。
 * 删除成功发 diary:entry-deleted（加密为 diary:encrypted-purged）通知宿主刷新；
 * 守卫拒写（磁盘有未解析行）静默——人话通知已由写层发出。
 */
export function showConfirm(loc: DiaryEntryLocator): void {
  const isEncrypted = !!loc.encrypted;
  void openFlowDialog({
    title: t('确认删除'),
    // 皮肤类串走域侧惯例（bz-<域>-flow-dialog）：撕页这张是「桌上撕下来的一角纸」，
    // 不是 core 通用流程框
    className: 'bz-diary-flow-dialog',
    message: isEncrypted
      ? t('确定删除这篇加密日记吗？\n\n此操作不可撤销，密文将从保险库永久销毁。')
      : t('确定要删除这篇日记吗？\n\n日记将移入 Obsidian 回收站（.trash），可在回收站恢复。'),
    actions: [
      { label: t('取消'), value: 'cancel' },
      // danger（issue 291 评审补）：加密分支不可撤销（销毁保险库密文），普通分支虽进回收站但仍是
      // 需要慎重的主动作——主按钮不得高亮（手册 §9/§10 的慎重决策口径）
      { label: t('删除日记'), value: 'ok', cta: true, danger: true },
    ],
  })
    .then(async (v) => {
      if (v !== 'ok') return;
      if (isEncrypted && loc.noteId) {
        // 加密条目：永久删除保险箱密文（ADR-0017）
        await deleteEncryptedEntry(loc.noteId);
        // 动作事件：加密日记密文销毁（本期无消费者，emit 即可）
        emitDomainEvent('diary:encrypted-purged', { noteId: loc.noteId });
      } else {
        const removed = await removeDiaryEntries(loc.date, await buildLocatorPredicateFor(loc.date, loc), {
          filePath: loc.filePath,
        });
        if (removed === 0) {
          notice(t('未能在日记数据中定位该条目，没有删除'), 'error');
          return;
        }
        // 动作事件：普通条目删除意图。A3（review-deep 架）：file-vacated 通道已随
        // ADR-0130 条目文件化退役，删除通知唯一出口 = 本处 diary:entry-deleted
        emitDomainEvent('diary:entry-deleted', { date: loc.date, time: loc.time, wasEncrypted: false });
      }
      // 删除成功通知带条目标识（review-deep 一致#11：对齐 memo/favorites「已删除X「名」」句式；
      // 日记条目以 日期+时间 标识，删错时可辨认是哪篇）
      notice(t('已删除日记「{date} {time}」', { date: loc.date, time: loc.time }), 'success');
    })
    .catch((err: any) => {
      if (err && (isUnparsedRefusal(err) || isDiaryReadFailure(err))) return; // 守卫拒删/读失败：人话通知已由写层发出
      // P3 审查修复：删除失败必须有人话提示（旧实现 .then 无 .catch，deleteEntry 抛错
      // 成为 unhandled rejection，用户确认后什么都没发生也无从排查）
      notice(t('删除日记失败：{msg}', { msg: err?.message || err }), 'error');
    });
}
