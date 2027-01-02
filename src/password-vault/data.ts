/**
 * 保险库（password-vault）数据层——密码数据唯一属主（ADR-0158 收口）。
 *
 * 历史：ADR-0085 曾把本实现迁入 encrypt/vault-data.ts（密码资产并入统一面板），
 * ADR-0109 拆回独立域时本文件降级为 re-export 壳，两份「一份实现 + 一份壳」并存；
 * ADR-0158 摘除 encrypt 面板密码资产视图，实现随属主迁回本域（encrypt/vault-data.ts 退役）。
 *
 * 密码条目数据源 = 保险库清单内 kind='password-vault' 的 SafeNote（同一主密码/解锁态）：
 *  - 增删改 = 整表重加密覆盖同一镜像（updateNotePayload / lockNote 首建）；
 *  - fav 字段为新增（旧 7 字段数据缺失时默认 false，兼容性冻结不破坏）。
 * 域事件：本模块写操作后广播 'password-vault:changed'（source=password-vault 跳过自重载）；
 * 外部（日记/其他消费者）写保险库清单由 SafeManager 广播 'encrypt:changed' 后本模块订阅重载；
 * 上锁（任意路径：encrypt lockSafe/锁屏/安全模式/本域 lock）由 SafeManager 广播
 * 'encrypt:unlock-changed'(unlocked=false) 后本模块自清明文缓存（深审新-2：单源收口，UI 层不必再清）。
 */
import { emitDomainEvent, onDomainEvent } from '../core/domain-bus';
import { t } from '../i18n/strings';
// 协议常量单源（深审新-3）：encrypt:changed / encrypt:unlock-changed 一律引 encrypt/data.ts 导出，
// 不再本地重声明字面量（改名/改值漂移即静默断链）；pv→encrypt 运行时边已存在，无环（encrypt/data 不回引本域）。
import { ENCRYPT_CHANGED_CHANNEL, ENCRYPT_UNLOCK_CHANGED_CHANNEL, type SafeManager } from '../encrypt/data';

/** 密码资产域事件通道（自己广播；source=password-vault 跳过自重载） */
export const PASSWORD_VAULT_CHANNEL = 'password-vault:changed' as const;

/** 默认生成字符集（与旧密码本同款；数据域唯一定义，encrypt/ui.ts 再导出保持公共面） */
export const DEFAULT_PW_CHARSET =
  '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ~!@$%^&*()_+';

export interface PasswordVaultEntry {
  id: string;
  platform: string;
  url: string;
  account: string;
  password: string;
  note: string;
  createdAt: string;
  /** 收藏（v1 原型新增字段；旧数据缺失默认 false） */
  fav: boolean;
}

/** 保险库清单条目约定：kind 值 + 虚拟路径/标题（与旧密码本域完全一致，共享同一数据） */
const VAULT_KIND = 'password-vault' as const;
const VAULT_PATH = 'CONFIG/.ENCRYPT/passwords';
const VAULT_TITLE = '密码本';

/** 平台聚合查询结果：{ platform, accounts[] }（按最近账号时间倒序） */
export interface PlatformGroup {
  platform: string;
  accounts: PasswordVaultEntry[];
}

export class PasswordVaultDataManager {
  private safe: SafeManager;
  pwData: PasswordVaultEntry[] = [];
  /** load 缓存（ticket 43 同款）：清单条目 + 原始密文字节；密文未变不重解密 */
  private loadCache: { noteId: string; cipher: string | null } | null = null;
  /** 域事件退订 */
  private offChanged: (() => void) | null = null;
  private offEncryptChanged: (() => void) | null = null;
  private offUnlockChanged: (() => void) | null = null;
  /** 自身写盘中标志：save() 期间跳过外部事件重载（自己写的 encrypt:changed 广播不触发自重载） */
  private saving = false;
  /** 外部变更回调（UI 订阅；外部改动 → 重载后回调） */
  onExternalChange: (() => void) | null = null;

  /** 显式注入 SafeManager（与保险库面板同一单例，共享解锁态/清单） */
  constructor(safe: SafeManager) {
    this.safe = safe;
    // - 本通道（password-vault:changed）：其他实例/自己写后广播，source=password-vault 跳过
    // - 保险库通道（encrypt:changed）：外部改同一 SafeNote → 重载 + 通知 UI
    this.offChanged = onDomainEvent<{ source?: string }>(PASSWORD_VAULT_CHANNEL, (evt) => {
      if (evt?.source === 'password-vault') return; // 自己发的，不重复重载
      void this.reloadFromExternal();
    });
    this.offEncryptChanged = onDomainEvent<{ noteId?: string }>(ENCRYPT_CHANGED_CHANNEL, (evt) => {
      // 只关心 password-vault 条目（保险库可能改其他笔记）
      const note = this.vaultNote;
      if (!note || (evt?.noteId && evt.noteId !== note.id)) return;
      void this.reloadFromExternal();
    });
    // 上锁自清（深审新-2）：「锁定保险库」等外部上锁路径够不到本域实例——任意 SafeManager
    // 上锁广播 unlocked=false 即自清明文，全表密码明文不跨上锁驻留内存
    this.offUnlockChanged = onDomainEvent<{ unlocked: boolean }>(ENCRYPT_UNLOCK_CHANGED_CHANNEL, (evt) => {
      if (evt?.unlocked !== false) return; // 只关心上锁；解锁后数据按需 load
      this.clearPlainCaches();
    });
  }

  /** 解锁态 = 保险库解锁态（同一把主密码） */
  get unlocked(): boolean {
    return this.safe.unlocked;
  }

  /** 底层 SafeManager（锁屏/首设判定用；与数据层同一实例） */
  get safeManager(): SafeManager {
    return this.safe;
  }

  private get vaultNote() {
    return this.safe.manifest.notes.find((n) => n.kind === VAULT_KIND) || null;
  }

  /** 外部变更处理：尝试重载（未解锁/失败静默，由 UI 自行决定展示） */
  private async reloadFromExternal(): Promise<void> {
    if (this.saving) return; // 自己写盘期间（广播 encrypt:changed）不触发自重载
    if (!this.safe.unlocked) return;
    try {
      await this.load();
      this.onExternalChange?.();
    } catch (e) {
      /* 外部变更但重载失败：保持旧内存态，不打断用户 */
    }
  }

  async load() {
    if (!this.safe.unlocked) {
      throw new Error(t('未解锁，无法加载数据'));
    }
    const note = this.vaultNote;
    if (!note) {
      this.pwData = [];
      this.loadCache = null;
      return;
    }
    const cipher = await this.safe.readNotePayloadRaw(note);
    if (this.loadCache && this.loadCache.noteId === note.id && this.loadCache.cipher === cipher) {
      return;
    }
    const plain = await this.safe.decryptNoteBody(note);
    if (plain === null) throw new Error(t('密码本数据解密失败'));
    let parsed: unknown;
    try {
      parsed = JSON.parse(plain);
    } catch (e) {
      throw new Error(t('密码本数据损坏'));
    }
    // 脏数据防御（P2，与旧密码本同款）：过滤非对象元素 + 归一化补齐字段
    this.pwData = Array.isArray(parsed)
      ? parsed.filter((x): x is PasswordVaultEntry => !!x && typeof x === 'object' && !Array.isArray(x))
      : [];
    this.pwData = this.pwData.map((item: any) => {
      if (!item.id) item.id = `pw-${Date.now()}-${Math.random()}`;
      if (!item.platform) item.platform = '';
      if (!item.url) item.url = '';
      if (!item.account) item.account = '';
      if (!item.password) item.password = '';
      if (!item.note) item.note = '';
      if (!item.createdAt) item.createdAt = new Date().toISOString();
      // fav 兼容：旧数据缺失默认 false
      if (item.fav === undefined) item.fav = false;
      return item;
    });
    this.loadCache = { noteId: note.id, cipher };
  }

  async save() {
    if (!this.safe.unlocked) {
      throw new Error(t('未解锁，无法保存数据'));
    }
    this.saving = true;
    try {
      const json = JSON.stringify(this.pwData, null, 2);
      const note = this.vaultNote;
      if (note) {
        await this.safe.updateNotePayload(note.id, json);
      } else {
        await this.safe.lockNote({
          path: VAULT_PATH,
          title: VAULT_TITLE,
          kind: VAULT_KIND,
          content: json,
          attachments: [],
        });
      }
    } finally {
      this.saving = false;
    }
    // 写后广播（source 标记自己，订阅端跳过自重载）
    emitDomainEvent(PASSWORD_VAULT_CHANNEL, { source: 'password-vault' });
  }

  /** 清明文缓存（pwData 整表明文 + load 缓存）；lock() 与上锁事件订阅共用同一份收口 */
  private clearPlainCaches(): void {
    this.pwData = [];
    this.loadCache = null;
  }

  lock() {
    this.safe.lock(); // 幂等短路；上锁广播会触发订阅自清，这里再显式清一道（直接调用时序兜底）
    this.clearPlainCaches();
  }

  // ---------- 平台聚合 ----------
  platforms(): PlatformGroup[] {
    const map = new Map<string, PasswordVaultEntry[]>();
    for (const d of this.pwData) {
      const key = d.platform || '(无平台)';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(d);
    }
    const list: PlatformGroup[] = [];
    for (const [platform, accounts] of map) {
      accounts.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || '') * -1);
      list.push({ platform, accounts });
    }
    list.sort((a, b) => (a.accounts[0]?.createdAt || '').localeCompare(b.accounts[0]?.createdAt || '') * -1);
    return list;
  }

  accountsOf(platform: string): PasswordVaultEntry[] {
    const key = platform || '(无平台)';
    return this.pwData
      .filter((d) => (d.platform || '(无平台)') === key)
      .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || '') * -1);
  }

  hasFav(platform: string): boolean {
    return this.accountsOf(platform).some((d) => d.fav);
  }

  favCount(platform: string): number {
    return this.accountsOf(platform).filter((d) => d.fav).length;
  }

  // ---------- 条目操作 ----------

  /** 内存快照（E1）：逐条浅拷贝——就地改对象的 mutator（toggleFav/updatePlatform）可回滚 */
  private snapshot(): PasswordVaultEntry[] {
    return this.pwData.map((d) => ({ ...d }));
  }

  /** 写事务（E1）：save 失败回滚内存到快照再 rethrow——磁盘/加密/清单写任一环节失败
   *  不残留幽灵条目/半改态（改盘前先恢复内存，交由 UI 层兜底提示 + 重渲染） */
  private async saveWithRollback(snap: PasswordVaultEntry[]): Promise<void> {
    try {
      await this.save();
    } catch (e) {
      this.pwData = snap;
      throw e;
    }
  }

  async addItem(item: Partial<PasswordVaultEntry>) {
    if (!this.unlocked) throw new Error('未解锁');
    const snap = this.snapshot();
    (item as any).id = `pw-${Date.now()}-${Math.random()}`;
    (item as any).createdAt = new Date().toISOString();
    if ((item as any).fav === undefined) (item as any).fav = false;
    this.pwData.unshift(item as PasswordVaultEntry);
    await this.saveWithRollback(snap);
  }

  async updateItem(id: string, newData: Partial<PasswordVaultEntry>) {
    if (!this.unlocked) throw new Error('未解锁');
    const index = this.pwData.findIndex((d) => d.id === id);
    if (index === -1) throw new Error('条目不存在');
    const snap = this.snapshot();
    this.pwData[index] = { ...this.pwData[index], ...newData };
    await this.saveWithRollback(snap);
  }

  async deleteItem(id: string) {
    if (!this.unlocked) throw new Error('未解锁');
    const index = this.pwData.findIndex((d) => d.id === id);
    if (index === -1) throw new Error('条目不存在');
    const snap = this.snapshot();
    this.pwData.splice(index, 1);
    await this.saveWithRollback(snap);
  }

  /** 删除整个平台（返回删除的账号数） */
  async removePlatform(platform: string): Promise<number> {
    if (!this.unlocked) throw new Error('未解锁');
    const key = platform || '(无平台)';
    const n = this.accountsOf(key).length;
    const snap = this.snapshot();
    this.pwData = this.pwData.filter((d) => (d.platform || '(无平台)') !== key);
    await this.saveWithRollback(snap);
    return n;
  }

  /** 编辑平台信息：改名/改链接应用到该平台全部账号 */
  async updatePlatform(platform: string, patch: { platform?: string; url?: string }) {
    if (!this.unlocked) throw new Error('未解锁');
    const key = platform || '(无平台)';
    const target = (patch.platform || '').trim() || key;
    const snap = this.snapshot();
    for (const d of this.pwData) {
      if ((d.platform || '(无平台)') === key) {
        d.platform = target;
        if (patch.url !== undefined) d.url = patch.url.trim();
      }
    }
    await this.saveWithRollback(snap);
  }

  async toggleFav(id: string) {
    if (!this.unlocked) throw new Error('未解锁');
    const d = this.pwData.find((x) => x.id === id);
    if (!d) throw new Error('条目不存在');
    const snap = this.snapshot();
    d.fav = !d.fav;
    await this.saveWithRollback(snap);
  }

  async clearAll() {
    if (!this.unlocked) throw new Error('未解锁');
    const snap = this.snapshot();
    this.pwData = [];
    await this.saveWithRollback(snap);
  }

  /** 搜索：平台/账号/备注（与旧密码本同口径） */
  search(keyword: string): PasswordVaultEntry[] {
    if (!this.unlocked) throw new Error('未解锁');
    // 空词返回拷贝（深审新-5）：渲染层对结果 .sort 就地排序，活引用会把排序回写 pwData
    // 并随下次写盘持久化（数组序即磁盘 JSON 序）
    if (!keyword) return this.pwData.slice();
    const lower = keyword.toLowerCase();
    return this.pwData.filter(
      (item) =>
        (item.platform || '').toLowerCase().includes(lower) ||
        (item.account || '').toLowerCase().includes(lower) ||
        (item.note || '').toLowerCase().includes(lower)
    );
  }

  /** 卸载清理：退订域事件 */
  destroy() {
    this.offChanged?.();
    this.offChanged = null;
    this.offEncryptChanged?.();
    this.offEncryptChanged = null;
    this.offUnlockChanged?.();
    this.offUnlockChanged = null;
  }
}

/* ---------- 快速生成密码·待存状态（2026-09-24 首页右键「快速生成密码」） ---------- */

/**
 * 首页「快速生成密码」（bz-password-vault-quick-gen）落下的一次性待存状态：
 * 生成即复制剪贴板供用户去用，同时把明文记在这里；之后密码本解锁成功（锁屏任意路径）
 * 由 UI 层消费——自动弹出添加窗并预填该密码（消费即清）。
 * 只驻内存、不上盘：明文密码落盘会击穿保险库「静态数据全密文」承诺；插件重载即失，
 * 本就是一次性便签语义。10 分钟 TTL 防陈旧突袭（点了生成却很久之后才解锁，
 * 冷不丁弹一个添加窗反而莫名其妙）。放数据层是依赖方向使然：index.ts（命令入口）
 * 与 ui.ts（解锁消费点）都要碰它，而 ui 不能回引 index（ADR-0002）。
 */
export interface PendingQuickPassword {
  password: string;
  /** 记入时刻（毫秒），TTL 判据 */
  ts: number;
}

const PENDING_QUICK_TTL_MS = 10 * 60 * 1000;

let pendingQuickPassword: PendingQuickPassword | null = null;

/** 记录待存密码（同刻覆盖旧值——以最后一次快速生成为准） */
export function setPendingQuickPassword(password: string): void {
  pendingQuickPassword = { password, ts: Date.now() };
}

/**
 * 消费待存密码：存在且未过期 → 返回明文并清除；没有/已过期 → 返回 null
 * （无论哪支都先把槽位清掉，一次性语义不留残值）。
 */
export function consumePendingQuickPassword(): string | null {
  const p = pendingQuickPassword;
  pendingQuickPassword = null;
  if (!p) return null;
  if (Date.now() - p.ts > PENDING_QUICK_TTL_MS) return null;
  return p.password;
}

/** 显式清除（插件卸载等内存态失效时机） */
export function clearPendingQuickPassword(): void {
  pendingQuickPassword = null;
}
