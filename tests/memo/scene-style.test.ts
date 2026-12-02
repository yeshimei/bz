// @vitest-environment node
/**
 * 场景外观纯数据层（票 575 / GitHub issue #3）。
 * 冻结口径：设置串宽容解析、键序稳定、孤儿键剪枝、自动分色稳定、图标白名单。
 */
import { describe, it, expect } from 'vitest';
import {
  SCENE_ICONS, SCENE_PALETTE, autoSceneColor, isHexColor, isSceneIcon,
  normalizeSceneStyle, parseSceneStyles, pruneSceneStyles, serializeSceneStyles,
} from '../../src/memo/scene-style';
import { sceneColor, sceneLeadHtml } from '../../src/memo/render';

describe('场景外观数据层（memoSceneStyles）', () => {
  it('色板与图标白名单：12 色 / 48 图标且无重复', () => {
    expect(SCENE_PALETTE).toHaveLength(12);
    expect(new Set(SCENE_PALETTE).size).toBe(12);
    expect(SCENE_ICONS).toHaveLength(48);
    expect(new Set(SCENE_ICONS).size).toBe(48);
    // 都是 Obsidian 内置 lucide 里核对过的名字（字母/数字/连字符）
    expect(SCENE_ICONS.every((n) => /^[a-z0-9-]+$/.test(n))).toBe(true);
  });

  it('isHexColor / isSceneIcon：只认合法值', () => {
    expect(isHexColor('#e67341')).toBe(true);
    expect(isHexColor('#fff')).toBe(true);
    expect(isHexColor('#E6734188')).toBe(true);
    expect(isHexColor('red')).toBe(false);
    expect(isHexColor('')).toBe(false);
    expect(isSceneIcon('dumbbell')).toBe(true);
    expect(isSceneIcon('not-an-icon')).toBe(false);
  });

  it('normalizeSceneStyle：非法字段丢弃、空外观返回 null', () => {
    expect(normalizeSceneStyle({ color: '#E67341', icon: 'dumbbell' })).toEqual({ color: '#e67341', icon: 'dumbbell' });
    expect(normalizeSceneStyle({ color: 'red' })).toBeNull();
    expect(normalizeSceneStyle({ icon: 'nope' })).toBeNull();
    expect(normalizeSceneStyle(null)).toBeNull();
    expect(normalizeSceneStyle([])).toBeNull();
  });

  it('parseSceneStyles：坏 JSON / 非对象 / 非法条目一律丢弃，不抛错', () => {
    expect(parseSceneStyles(undefined)).toEqual({});
    expect(parseSceneStyles('')).toEqual({});
    expect(parseSceneStyles('{bad json')).toEqual({});
    expect(parseSceneStyles('[]')).toEqual({});
    expect(parseSceneStyles('"x"')).toEqual({});
    expect(parseSceneStyles(JSON.stringify({
      健身: { color: '#d1603d', icon: 'dumbbell' },
      坏色: { color: 'red' },
      坏图标: { icon: 'nope' },
      空: {},
      ' 副业 ': { color: '#6f6fd0' },
    }))).toEqual({
      健身: { color: '#d1603d', icon: 'dumbbell' },
      副业: { color: '#6f6fd0' },
    });
  });

  it('serializeSceneStyles：键按字典序、空值丢弃、与 parse 往返一致', () => {
    const text = serializeSceneStyles({
      养猫: { color: '#c96a9a', icon: 'cat' },
      健身: { color: '#d1603d' },
      空: {},
    });
    expect(text).toBe('{"健身":{"color":"#d1603d"},"养猫":{"color":"#c96a9a","icon":"cat"}}');
    expect(parseSceneStyles(text)).toEqual({ 健身: { color: '#d1603d' }, 养猫: { color: '#c96a9a', icon: 'cat' } });
    expect(serializeSceneStyles({})).toBe('{}');
  });

  it('pruneSceneStyles：只留当前场景列表里的键', () => {
    const map = { 健身: { color: '#d1603d' }, 已删场景: { icon: 'cat' } };
    expect(pruneSceneStyles(map, ['剪藏', '健身'])).toEqual({ 健身: { color: '#d1603d' } });
    expect(pruneSceneStyles(map, [])).toEqual({});
  });

  it('autoSceneColor：同名恒同色、落到 12 色板上；加删场景不影响其他场景', () => {
    expect(autoSceneColor('健身')).toBe(autoSceneColor('健身'));
    expect(autoSceneColor('健身')).not.toBe(autoSceneColor('养猫'));
    for (const name of ['健身', '副业', '读书', '旅行', '养猫', '家务', '购物', '']) {
      expect(SCENE_PALETTE).toContain(autoSceneColor(name));
    }
  });

  it('sceneColor 优先级：自定义色 > 内置六场景固定色 > 自动色', () => {
    const styles = { 工作: { color: '#111111' }, 健身: { color: '#d1603d' } };
    expect(sceneColor('工作', styles)).toBe('#111111'); // 自定义覆盖内置固定色
    expect(sceneColor('学习', styles)).toBe('#4c9e6c'); // 未配 → 内置固定色
    expect(sceneColor('健身', styles)).toBe('#d1603d'); // 自定义
    expect(sceneColor('家务', styles)).toBe(autoSceneColor('家务')); // 未配 → 自动
    expect(sceneColor('工作')).toBe('#b25757'); // 旧签名：只知名字
  });

  it('sceneColor 无外观时不再一律灰点（票 575）', () => {
    expect(sceneColor('代码')).toBe('#4c82c8');
    expect(sceneColor('不存在')).toBe(autoSceneColor('不存在'));
    expect(sceneColor('不存在')).not.toBe('#8b8f9a');
  });

  it('sceneLeadHtml：自定义图标槽带染色变量，且图标优先于 emoji', () => {
    const h = sceneLeadHtml({ scene: '健身', dot: '#d1603d', icon: 'dumbbell' }, 'bz-rail-dot');
    expect(h).toContain('bz-memo-scene-lead');
    expect(h).toContain('data-lucide="dumbbell"');
    expect(h).toContain('--bz-memo-scene-tint:#d1603d');
    expect(h).not.toContain('bz-rail-emoji');
    // 带 emoji 的场景配了图标 → 图标胜
    const emo = sceneLeadHtml({ scene: '🏠 家', dot: '#8a9a4e', icon: 'house' }, 'bz-rail-dot');
    expect(emo).toContain('data-lucide="house"');
    expect(emo).not.toContain('bz-rail-emoji');
    // 未配图标 → 仍是 emoji 槽
    expect(sceneLeadHtml({ scene: '🏠 家', dot: '#8a9a4e' }, 'bz-rail-dot')).toContain('bz-rail-emoji');
    // 显式配了颜色的 emoji 场景 → 色点压过 emoji（否则颜色无处可见，票 575 自审修复）
    const colored = sceneLeadHtml({ scene: '🏠 家', dot: '#8a9a4e', custom: true }, 'bz-rail-dot');
    expect(colored).toContain('bz-rail-dot');
    expect(colored).toContain('--bz-rail-tint:#8a9a4e');
    expect(colored).not.toContain('bz-rail-emoji');
  });
});
