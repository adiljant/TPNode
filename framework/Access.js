import crypto from 'node:crypto';
import { HttpError } from './helpers.js';

const DEFAULT_CONF = {
  session: 'user',      // 登录用户保存在 session 里的键名
  uid: 'uid',           // 用户对象里的主键字段
  group: 'group',       // 用户对象里的用户组字段
  guest: 'guest',       // 未登录时视为的组
  super: 'admin',       // 超级组名（默认拥有全部权限）
  groups: {},           // 组名 => 权限列表（数组或逗号/空格分隔字符串）
  db: null,             // 用户组表名（可选），读取 name / rights / allow_ip
  loginUrl: null,       // 未登录且是页面请求时的跳转地址
  denyUrl: null,        // 无权限且是页面请求时的跳转地址
  token: false,         // 是否启用 CSRF 校验
  tokenKey: '_token',   // 表单 / 参数里的 token 字段名
  tokenTtl: 7200,       // token 有效期（秒）
  tokenOnce: true,      // token 是否一次性
  ipAllow: [],          // IP 白名单，非空时只有名单内可访问
  ipDeny: [],           // IP 黑名单
  throw: false          // true = 拒绝时直接抛 HttpError 而不是输出响应/跳转
};

/**
 * 安全的站内跳转路径检查（防止开放重定向攻击，如 //evil.com 或 javascript:）
 */
export function safeRedirect(url, fallback = '/') {
  const raw = String(url ?? '').trim();
  const check = raw.toLowerCase().replace(/[\x00-\x20\x7f]/g, '');
  const ok =
    check !== '' &&
    check[0] !== '\\' &&
    !(check[0] === '/' && check.length > 1 && (check[1] === '/' || check[1] === '\\')) &&
    (check[0] === '/' || check[0] === '?' || check[0] === '#');
  return ok ? raw : fallback;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function ipv4ToInt(ip) {
  const clean = String(ip || '').trim().replace(/^::ffff:/i, '');
  const parts = clean.split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    num = ((num << 8) | n) >>> 0;
  }
  return num;
}

function createHandledError(status, message) {
  const err = new HttpError(status, message);
  err._handled = true;
  return err;
}

/**
 * 权限控制（参考 Typecho 的 Typecho_Access 与 FastPHP Access 设计）
 *
 * 在 Node.js 异步并发场景下按请求实例化，挂在 ctx.access / req.access / controller.access 上，
 * 避免多用户并发时共享全局单例导致登录态串号。
 *
 * 功能一览：
 *   登录态: user() / setUser() / login() / logout() / isLogin() / uid() / group()
 *   权限:   rights() / isSuper() / can() / check() / checkLogin() / checkOwner() / checkMethod()
 *   CSRF:   token() / checkToken() / tokenField()
 *   IP限制: checkIp() / clientIp() / ipInList()
 *   中间件: Access.guard(rule, message) / Access.requireLogin(message)
 */
export class Access {
  /**
   * @param {object} ctxOrConf  请求上下文 { req, res, session, app } 或纯配置对象（单元测试用）
   * @param {object} extraConf  额外覆盖配置
   */
  constructor(ctxOrConf = {}, extraConf = {}) {
    const isCtx = Boolean(ctxOrConf && (ctxOrConf.req || ctxOrConf.app || ctxOrConf.session));
    this.ctx = isCtx ? ctxOrConf : null;
    this.req = isCtx ? ctxOrConf.req : null;
    this.res = isCtx ? ctxOrConf.res : null;
    this.session = isCtx ? ctxOrConf.session : null;
    this.app = isCtx ? ctxOrConf.app : null;

    const appConf = this.app?.config?.access || {};
    const directConf = isCtx ? {} : (ctxOrConf || {});
    this.conf = { ...DEFAULT_CONF, ...appConf, ...directConf, ...extraConf };

    this._user = undefined; // undefined 表示尚未从 session 读取；null 表示确认未登录
    this._rights = null;
    this._loaded = false;
    this._groupDbCache = new Map();
    this._denied = false;
  }

  /**
   * 路由/控制器中间件：要求登录
   */
  static requireLogin(message = null) {
    return async (ctx, next) => {
      await ctx.access.checkLogin(message);
      return next();
    };
  }

  /**
   * 路由/控制器中间件：检查权限规则（支持 post.add / post.* / * / a|b / a&b）
   */
  static guard(rule, message = null) {
    return async (ctx, next) => {
      await ctx.access.check(rule, message);
      return next();
    };
  }

  configure(conf = {}) {
    this.conf = { ...this.conf, ...conf };
    this._loaded = false;
    this._rights = null;
    this._groupDbCache.clear();
    return this;
  }

  config(key = null) {
    if (key === null) return { ...this.conf };
    return this.conf[key] !== undefined ? this.conf[key] : null;
  }

  /* ================= 登录态 ================= */

  async user() {
    if (this._user !== undefined) return this._user;
    if (!this.session) {
      this._user = null;
      return null;
    }
    const saved = await this.session.get(this.conf.session, null);
    if (!saved || (typeof saved === 'object' && Object.keys(saved).length === 0)) {
      this._user = null;
    } else {
      this._user = saved;
    }
    return this._user;
  }

  /**
   * 手动注入用户（单元测试、Token 接管登录态时使用）
   */
  setUser(user) {
    this._user = user || null;
    this._loaded = false;
    this._rights = null;
    return this;
  }

  /**
   * 登录：写入 Session 并重建 Session ID（防止会话固定攻击）
   */
  async login(user) {
    if (!user || typeof user !== 'object') {
      throw new Error('login() 需要传入用户对象');
    }
    if (this.session) {
      if (typeof this.session.regenerate === 'function') {
        await this.session.regenerate();
      }
      await this.session.set(this.conf.session, user);
    }
    this._user = user;
    this._loaded = false;
    this._rights = null;
    return this;
  }

  /**
   * 退出：销毁服务端 Session 并清理 Cookie
   */
  async logout() {
    if (this.session) {
      await this.session.destroy();
    }
    this._user = null;
    this._loaded = false;
    this._rights = null;
    return this;
  }

  async isLogin() {
    const user = await this.user();
    if (!user) return false;
    const id = await this.uid();
    return id !== null && id !== undefined && String(id) !== '' && String(id) !== '0';
  }

  async uid() {
    const user = await this.user();
    if (!user) return 0;
    const val = user[this.conf.uid];
    return val === undefined || val === null ? 0 : val;
  }

  async group() {
    if (!(await this.isLogin())) return this.conf.guest;
    const user = await this.user();
    const grp = user?.[this.conf.group];
    return grp === undefined || grp === null || grp === '' ? this.conf.guest : String(grp);
  }

  /* ================= 权限 ================= */

  async rights() {
    if (this._loaded) return this._rights;
    this._loaded = true;
    const group = await this.group();

    // 1. 数据库优先（表字段：name / rights / allow_ip）
    if (this.conf.db) {
      const row = await this._fetchGroupFromDb(group);
      if (row && row.rights !== undefined && row.rights !== null) {
        this._rights = this._splitRights(row.rights);
        return this._rights;
      }
    }

    // 2. 回退到配置对象
    const groups = this.conf.groups || {};
    this._rights = groups[group] !== undefined ? this._splitRights(groups[group]) : [];
    return this._rights;
  }

  async isSuper() {
    const group = await this.group();
    if (group === this.conf.super) return true;
    const list = await this.rights();
    return list.includes('*') || list.includes('all');
  }

  /**
   * 权限判断（不抛异常，适合控制器和模板里使用）
   * 支持：post.add / post.* / * / a|b / a&b / 数组
   */
  async can(rule) {
    if (await this.isSuper()) return true;
    return this._matchRule(rule);
  }

  /**
   * 权限检查，失败按策略拒绝（401 或 403）
   */
  async check(rule, message = null) {
    if (await this.can(rule)) return true;
    if (rule === '*' && !(await this.isLogin())) {
      this.deny(message ?? '请先登录', 401);
      return false;
    }
    this.deny(message ?? '没有操作权限', 403);
    return false;
  }

  async checkLogin(message = null) {
    if (await this.isLogin()) return true;
    this.deny(message ?? '请先登录', 401);
    return false;
  }

  /**
   * 资源归属检查：超级组放行；否则必须登录，且为本人或拥有 `<field>.all` 权限
   */
  async checkOwner(ownerId, message = null, field = null) {
    if (await this.isSuper()) return true;
    await this.checkLogin();
    const uid = await this.uid();
    if (String(uid) === String(ownerId)) return true;
    if (field && (await this.can(`${field}.all`))) return true;
    this.deny(message ?? '不能操作他人的数据', 403);
    return false;
  }

  /**
   * 限制允许的 HTTP 请求方法（支持表单 _method 覆盖）
   */
  checkMethod(methods, message = null) {
    const allowed = (Array.isArray(methods) ? methods : [methods]).map((m) => String(m).toUpperCase());
    let current = String(this.req?.method || 'GET').toUpperCase();
    const override = this.req?.post?.('_method');
    if (override) current = String(override).toUpperCase();
    if (allowed.includes(current)) return true;
    this.deny(message ?? '请求方式不允许', 405);
    return false;
  }

  /* ================= CSRF ================= */

  async token(action = '') {
    const store = await this._readTokenStore();
    const key = this._tokenKey(action);
    const now = Math.floor(Date.now() / 1000);

    if (store[key] && Number(store[key].e) > now) {
      return store[key].v;
    }

    const value = crypto.randomBytes(16).toString('hex');
    store[key] = { v: value, e: now + Number(this.conf.tokenTtl || 7200) };

    // 顺手清理过期项，避免 session 膨胀
    for (const [k, item] of Object.entries(store)) {
      if (!item || typeof item !== 'object' || Number(item.e) <= now) {
        delete store[k];
      }
    }
    if (this.session) {
      await this.session.set('__tp_token', store);
    }
    return value;
  }

  async checkToken(action = '', once = null) {
    if (!this.conf.token) return true;
    const isOnce = once === null ? Boolean(this.conf.tokenOnce) : Boolean(once);
    const key = this._tokenKey(action);
    const store = await this._readTokenStore();
    const item = store[key];
    const now = Math.floor(Date.now() / 1000);

    if (!item || typeof item !== 'object' || !item.v || Number(item.e) <= now) {
      if (item && this.session) {
        delete store[key];
        await this.session.set('__tp_token', store);
      }
      this.deny('表单已过期，请刷新页面重试', 403);
      return false;
    }

    const expect = Buffer.from(String(item.v), 'utf8');
    const givenRaw = this._tokenFromRequest();
    const given = Buffer.from(String(givenRaw), 'utf8');
    const match = givenRaw !== '' && expect.length === given.length && crypto.timingSafeEqual(expect, given);

    if (!match) {
      this.deny('表单已过期，请刷新页面重试', 403);
      return false;
    }

    if (isOnce && this.session) {
      delete store[key];
      await this.session.set('__tp_token', store);
    }
    return true;
  }

  async tokenField(action = '') {
    const key = escapeHtml(this.conf.tokenKey);
    const val = escapeHtml(await this.token(action));
    return `<input type="hidden" name="${key}" value="${val}">`;
  }

  /* ================= IP 限制 ================= */

  async checkIp(message = null) {
    const ip = this.clientIp();
    const deny = Array.isArray(this.conf.ipDeny) ? [...this.conf.ipDeny] : [];
    const allow = Array.isArray(this.conf.ipAllow) ? [...this.conf.ipAllow] : [];

    // 合并数据库用户组表的 allow_ip（逗号分隔）
    if (this.conf.db) {
      const row = await this._fetchGroupFromDb(await this.group());
      if (row?.allow_ip) {
        const dbAllow = String(row.allow_ip).split(',').map((s) => s.trim()).filter(Boolean);
        allow.push(...dbAllow);
      }
    }

    if (deny.length > 0 && this.ipInList(ip, deny)) {
      this.deny(message ?? '当前 IP 已被禁止访问', 403);
      return false;
    }
    if (allow.length > 0 && !this.ipInList(ip, allow)) {
      this.deny(message ?? '当前 IP 不在允许范围内', 403);
      return false;
    }
    return true;
  }

  clientIp() {
    const ip = this.req?.ip?.() || '127.0.0.1';
    return String(ip).replace(/^::ffff:/i, '');
  }

  /**
   * IP 是否命中列表，支持：
   *   - 精确地址: 192.168.1.5
   *   - 通配网段: 192.168.*
   *   - CIDR:     10.0.0.0/8
   */
  ipInList(ip, list = []) {
    const cleanIp = String(ip || '').trim().replace(/^::ffff:/i, '');
    const ipInt = ipv4ToInt(cleanIp);
    if (ipInt === null) return false;

    for (const rawItem of list) {
      const item = String(rawItem || '').trim();
      if (!item) continue;

      if (item.includes('/')) {
        const [subnet, bitsStr] = item.split('/', 2);
        const bits = Number(bitsStr);
        const subInt = ipv4ToInt(subnet);
        if (subInt === null || !Number.isInteger(bits) || bits < 0 || bits > 32) continue;
        const mask = bits === 0 ? 0 : ((0xffffffff << (32 - bits)) >>> 0);
        if (((ipInt & mask) >>> 0) === ((subInt & mask) >>> 0)) return true;
        continue;
      }

      if (item.includes('*')) {
        const pattern = '^' + item.replace(/\./g, '\\.').replace(/\*/g, '\\d{1,3}(\\.\\d{1,3})*') + '$';
        if (new RegExp(pattern).test(cleanIp)) return true;
        continue;
      }

      if (item === cleanIp) return true;
    }
    return false;
  }

  /* ================= 拒绝输出 ================= */

  deny(message = '没有操作权限', code = 403) {
    const status = Number(code) || 403;
    if (this.conf.throw || !this.res) {
      throw new HttpError(status, message);
    }
    if (this._denied) {
      throw createHandledError(status, message);
    }
    this._denied = true;

    if (this._wantsJson()) {
      this.res.json({ code: status, msg: message, data: null }, status);
      throw createHandledError(status, message);
    }

    const redirectUrl = status === 401 ? this.conf.loginUrl : this.conf.denyUrl;
    if (redirectUrl && !this.res.sent) {
      this.res.redirect(safeRedirect(redirectUrl, '/'));
      throw createHandledError(status, message);
    }

    throw new HttpError(status, message);
  }

  _wantsJson() {
    if (!this.req) return false;
    if (this.req.isAjax?.() || this.req.isJson?.()) return true;
    const accept = String(this.req.header?.('accept', '') || '');
    return accept.toLowerCase().includes('application/json');
  }

  /* ================= 内部方法 ================= */

  async _matchRule(rule) {
    if (Array.isArray(rule)) {
      for (const item of rule) {
        if (await this._matchRule(item)) return true;
      }
      return false;
    }

    const text = String(rule ?? '').trim();
    if (!text) return false;
    // '*' 作为查询规则表示“只要已登录就行”
    if (text === '*') return this.isLogin();

    if (text.includes('|')) {
      for (const part of text.split('|')) {
        if (await this._matchRule(part.trim())) return true;
      }
      return false;
    }

    if (text.includes('&')) {
      for (const part of text.split('&')) {
        if (!(await this._matchRule(part.trim()))) return false;
      }
      return true;
    }

    const list = await this.rights();
    for (const rightRaw of list) {
      const right = String(rightRaw || '').trim();
      if (!right || right === 'all') continue;
      if (right === '*' || right === text) return true;
      // 授权项支持前缀通配（post.* 命中 post.add），但禁止反向匹配（防止窄权限通过宽检查）
      if (right.endsWith('.*') && text.startsWith(right.slice(0, -1))) {
        return true;
      }
    }
    return false;
  }

  _splitRights(rights) {
    if (Array.isArray(rights)) return rights.map((r) => String(r).trim()).filter(Boolean);
    const text = String(rights ?? '').trim();
    if (!text) return [];
    return text.split(/[,|\s]+/).map((s) => s.trim()).filter(Boolean);
  }

  async _fetchGroupFromDb(group) {
    if (this._groupDbCache.has(group)) return this._groupDbCache.get(group);
    this._groupDbCache.set(group, null);
    if (!this.conf.db || !this.app?.db) return null;
    try {
      const row = await this.app.db.name(this.conf.db).where('name', group).find();
      if (row) {
        this._groupDbCache.set(group, row);
        return row;
      }
    } catch {
      return null;
    }
    return null;
  }

  async _readTokenStore() {
    if (!this.session) return {};
    const store = await this.session.get('__tp_token', {});
    return store && typeof store === 'object' ? { ...store } : {};
  }

  _tokenKey(action) {
    return action === null || action === undefined || action === '' ? 'default' : String(action);
  }

  _tokenFromRequest() {
    if (!this.req) return '';
    const key = this.conf.tokenKey;
    const paramVal = this.req.param?.(key);
    if (paramVal !== undefined && paramVal !== null && paramVal !== '') {
      return String(paramVal);
    }
    for (const h of ['x-csrf-token', 'x-token']) {
      const hVal = this.req.header?.(h);
      if (hVal !== undefined && hVal !== null && hVal !== '') {
        return String(hVal);
      }
    }
    return '';
  }
}
