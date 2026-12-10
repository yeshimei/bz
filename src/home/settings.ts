/**
 * 首页（home 域）设置 schema（2026-09-10 用户拍板；2026-09-11 issue 287 扩时间线六项、
 * issue 288 拆细分组 + 去「已跳过」）。
 *
 * 四组，顺序固定：**外观 → 时间线 → 内容过滤 → 预告栏**。
 *  「时间线」只放时间线**自己长什么样**（字号 / 时间范围 / 默认打开日 / 显示时刻列）。
 *  「内容过滤」只放**哪些痕迹进来**（产出 / 状态推进 / 点评 ✦）——
 *  与「长相」分开，用户 2026-09-11 明确要求（「全部放到时间线中不太对」）。
 *  「预告栏」= 右侧那一栏（明天预告卡），它不是时间线的一部分，单开一组。
 *  - 「外观」= 与其他域同范式（issue 246）：布局行「活动河」+ 主题行「米白」，
 *    占位键 homeLayout/homeSkin（可看可选可落盘；域 UI 消费在首页真做皮肤时接入，
 *    届时挂 onChange 热切换——与日记本/剪藏本等占位域同口径）。
 *  - 全部键直绑，首页每次打开现读（见 ui.ts readHomeSettings），改完再开即生效。
 *  - 「入口」= 首页入口的顺序与显隐，**内联在面板里**编辑（custom 行 + ./entry-editor，
 *    不再开浮层弹窗、不再有「编辑入口…」按钮，也不再挂说明小字行）。
 * **按端各一份、互不影响**：桌面端只显示/只改桌面那套（顺序 + 隐藏），
 * 移动端只显示/只改移动那套 —— 由 entry-editor 依环境判定，schema 层不传端。
 * 数据落 home.json（见 ./order），与首页渲染共用 shared.visibleDomains 同一口径。
 */
import { getApp } from '../core/app';
import type { SettingsSchema } from '../core/settings-schema';
import { mountHomeEntryEditor } from './entry-editor';

export function homeSettingsSchema(): SettingsSchema {
  return {
    groups: [
      {
        // 外观组（issue 246 范式，与各域同款置顶）：布局/主题各一档占位单卡
        icon: 'palette',
        name: '外观',
        rows: [
          { type: 'choiceCards', name: '面板布局', binding: { key: 'homeLayout' }, options: [{ value: 'default', label: '活动河', prevClass: 'bz-sp-prev-panel' }] },
          { type: 'choiceCards', name: '面板主题', binding: { key: 'homeSkin' }, layoutKey: 'homeLayout', options: [{ value: 'cream', label: '米白', layout: 'default', prevClass: 'bz-sp-prev-cream' }] },
          {
            type: 'toggle',
            name: '关闭动效',
            desc: '打开后停止入场与视差及卡片倾斜，下次打开首页生效',
            binding: { key: 'homeDisableMotion' },
          },
        ],
      },
      {
        // 时间线组（issue 288 拆分后）：只剩「时间线自己长什么样」四行——顺序按「看字 → 看多久 → 从哪天开始看 → 那一列要不要」
        icon: 'activity',
        name: '时间线',
        rows: [
          {
            type: 'select',
            name: '时间线字号',
            desc: '时间线的信息密度',
            binding: { key: 'homeTimelineSize' },
            options: [
              { value: 'compact', label: '紧凑' },
              { value: 'normal', label: '标准' },
              { value: 'loose', label: '宽松' },
            ],
          },
          {
            type: 'select',
            name: '时间范围',
            desc: '周历可回翻的天数',
            binding: { key: 'homeTimelineRange' },
            options: [
              { value: 'today', label: '当天' },
              { value: '3d', label: '最近 3 天' },
              { value: 'week', label: '本周' },
            ],
          },
          {
            type: 'select',
            name: '默认打开日',
            desc: '打开首页时定位的日期',
            binding: { key: 'homeDefaultDay' },
            options: [
              { value: 'today', label: '今天' },
              { value: 'lastActive', label: '最后有动静的那天' },
            ],
          },
          {
            type: 'toggle',
            name: '显示时刻列',
            desc: '时间线每行显示的时刻',
            binding: { key: 'homeTimelineTime' },
          },
        ],
      },
      {
        // 内容过滤组（issue 288 从时间线组拆出）：只放「哪些痕迹进来」，与「长相」分开。
        // 2026-10-29 时间线换源（各域数据文件现算）后重写：原来的「小橘点评」装着评分/影评/归档，
        // 名不副实；「跳过痕迹」的事件源（聚合讯跳过）已随换源下线，开关成了空转，整行删掉。
        icon: 'funnel',
        name: '内容过滤',
        rows: [
          {
            type: 'toggle',
            name: '产出动作',
            desc: '写完的收进来的读完的记录',
            binding: { key: 'homeTimelineProduce' },
          },
          {
            type: 'toggle',
            name: '状态推进',
            desc: '加入片单开始读挂成闲置这类推进',
            binding: { key: 'homeTimelineProgress' },
          },
          {
            // note 类现在装的是「记录与评价」：评分、影评、书评、归档、锁入保险库、物品离场
            type: 'toggle',
            name: '记录与评价',
            desc: '评分影评归档锁入留下的痕迹',
            binding: { key: 'homeTimelineNotes' },
          },
        ],
      },
      {
        // 预告栏组（issue 288 拆出）：右侧那一栏不属于时间线，自己一组
        icon: 'calendar-clock',
        name: '预告栏',
        rows: [
          {
            type: 'toggle',
            name: '明天预告卡',
            desc: '右侧的复习剪藏与日记预告栏',
            binding: { key: 'homeNextCards' },
          },
        ],
      },
      {
        // 行为组（2026-11-10 用户拍板，承接 GitHub issue #2 的补充答复）：
        // 首页作为「母船」的走位开关，默认关——老用户无感，主动打开才生效。
        icon: 'corner-up-left',
        name: '行为',
        rows: [
          {
            type: 'toggle',
            name: '关闭后回到首页',
            desc: '从首页点进的功能，关掉后回到首页',
            binding: { key: 'homeReturnAfterClose' },
          },
        ],
      },
      {
        // 入口组（排最后）：拖动排序 + 移除/加回，内联编辑器
        icon: 'layout-grid',
        name: '入口',
        rows: [
          {
            type: 'custom',
            render: (body) => mountHomeEntryEditor(body, getApp()),
          },
        ],
      },
    ],
  };
}
