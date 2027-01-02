/**
 * 备忘录（memo）域设置 schema（接入设置面板；窗口内无设置按钮，收敛进 Obsidian 设置面板）
 * 设置键全部绑定旧 memo 既有键（memoScenarios/memoSortMode/…）——并存期与旧 memo 共享
 * 设置、删旧域后零迁移。
 * 提醒组：启动自动弹出 / 打开笔记提醒已由本域提醒后台承担（memo/reminder.ts，
 * 落点=备忘录面板；memo→memo 接管迁移第 3 项提前实施），旧 memo 侧对应入口已改道移除。
 */
import { getSettings, saveSettings } from '../core/settings-provider';
import type { SettingsSchema } from '../core/settings-schema';
import { t } from '../i18n/strings';
import { skinPackOptions } from '../core/skin-pack';
import { MemoData } from './data';
import { applyMemoSkin, BUILTIN_MEMO_SKIN } from './ui';

/** 场景变更后即时生效：重建数据层场景列表（打开中的面板下次渲染即用） */
function memoReloadScenes() {
  MemoData.init(getSettings());
}

export function memoSettingsSchema(): SettingsSchema {
  return {
    groups: [
      {
        // 外观组（标准化：与其他域同范式置顶——布局行占位单卡，主题=memoSkin；
        // 主题 = 内置首套「编辑部」+ 已就绪的远端「纸感手账」（ADR-0199：未就绪不进选择卡）；
        // 布局维度待皮肤设计时接入）
        icon: 'palette',
        name: t('外观'),
        rows: [
          { type: 'choiceCards', name: t('面板布局'), binding: { key: 'memoLayout' }, options: [{ value: 'default', label: t('清单'), prevClass: 'bz-sp-prev-panel' }] },
          {
            type: 'choiceCards',
            name: t('面板主题'),
            binding: { key: 'memoSkin' },
            layoutKey: 'memoLayout',
            options: skinPackOptions('memo', [
              // 编辑部置首（2026-09-22 用户拍板）：与默认值 memoSkin:'editorial' 同口径——
              // 第一张卡就是新装 / 缺省时落到的那个
              { value: BUILTIN_MEMO_SKIN, label: t('编辑部'), layout: 'default', prevClass: `bz-skinprev-${BUILTIN_MEMO_SKIN}` },
            ]),
            onChange: (v) => applyMemoSkin(v),
          },
        ],
      },
      {
        icon: 'eye',
        name: t('显示'),
        rows: [
          {
            type: 'select',
            name: t('打开默认场景'),
            desc: t('打开备忘录面板时默认选中的场景'),
            binding: { key: 'memoOpenScene' },
            options: [
              { value: '@last', label: t('上次停留') },
              { value: '全部', label: t('全部') },
              { value: '今日', label: t('今日') },
              { value: '重要', label: t('重要') },
              ...MemoData.getScenarios().map((sc) => ({ value: sc, label: t(sc) })),
            ],
          },
          {
            type: 'select',
            name: t('默认排序方式'),
            desc: t('面板条目按所选规则排序'),
            binding: { key: 'memoSortMode' },
            options: [
              { value: 'priority', label: t('紧急优先') },
              { value: 'due', label: t('仅按到期时间') },
              { value: 'created', label: t('按创建时间') },
            ],
          },
          {
            type: 'toggle',
            name: t('默认显示已完成'),
            desc: t('打开面板时同时展开已完成折叠区'),
            binding: { key: 'memoShowArchivedByDefault' },
          },
          {
            type: 'select',
            name: t('已完成显示范围'),
            desc: t('已完成折叠区展示的天数'),
            binding: { key: 'memoDoneWindow' },
            options: [
              { value: '7', label: t('近 7 天') },
              { value: '30', label: t('近 30 天') },
              { value: '90', label: t('近 90 天') },
              { value: 'all', label: t('全部') },
            ],
          },
        ],
      },
      {
        icon: 'pencil-line',
        name: t('新建'),
        rows: [
          {
            type: 'select',
            name: t('新条目默认优先级'),
            desc: t('新建备忘录时默认选中的优先级'),
            binding: { key: 'memoDefaultPriority' },
            options: [
              { value: 'minor', label: t('次要') },
              { value: 'important', label: t('重要') },
            ],
          },
          {
            type: 'select',
            name: t('新条目默认场景'),
            desc: t('新建备忘录时默认选用的场景'),
            binding: { key: 'memoDefaultScene' },
            options: [
              { value: '', label: t('第一个场景') },
              ...MemoData.getScenarios().map((sc) => ({ value: sc, label: t(sc) })),
            ],
          },
        ],
      },
      {
        icon: 'tags',
        name: t('场景列表'),
        rows: [
          {
            type: 'textarea',
            name: t('自定义场景列表'),
            desc: t('逗号分隔的场景名列表'),
            placeholder: '剪藏,工作,学习,生活,代码,公开课',
            binding: { key: 'memoScenarios' },
            onCommit: memoReloadScenes,
          },
        ],
      },
      {
        icon: 'bell',
        name: t('提醒'),
        rows: [
          {
            type: 'toggle',
            name: t('启动时自动弹出'),
            desc: t('启动时自动打开备忘录面板提醒到期事项'),
            binding: { key: 'autoPopupOnStart' },
          },
          {
            type: 'toggle',
            name: t('打开笔记自动提醒'),
            desc: t('打开笔记时弹出备忘录面板并定位'),
            binding: {
              get: () => getSettings().openNoteReminder !== false,
              set: (v) => {
                (getSettings() as any).openNoteReminder = v;
              },
              save: () => saveSettings(),
            },
          },
        ],
      },
    ],
  };
}
