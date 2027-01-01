import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ejs from 'ejs';
import { View } from './View.js';
import { safeRedirect } from './Access.js';
import { HttpError, ValidateError } from './helpers.js';

const FRAMEWORK_VIEW_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'view');

/**
 * 基础控制器（对标 ThinkPHP BaseController）
 * - 支持 initialize() 异步初始化钩子
 * - 支持 middleware 属性（含 only / except 过滤）
 * - 支持 emptyAction(actionName) 空操作兜底
 */
export class Controller {
  /**
   * 控制器中间件声明，支持以下写法：
   * static middleware = [
   *   LogMiddleware,
   *   { handler: AuthMiddleware, except: ['index', 'login'] },
   *   { handler: RateLimitMiddleware, only: ['save', 'update'] }
   * ];
   */
  static middleware = [];

  constructor(ctx) {
    this.ctx = ctx;
    this.app = ctx.app;
    this.request = ctx.req;
    this.req = ctx.req;
    this.response = ctx.res;
    this.res = ctx.res;
    this.db = ctx.app.db;
    this.cache = ctx.app.cache;
    this.log = ctx.app.log;
    this.config = ctx.app.config;
    this.env = ctx.app.env;
    this.session = ctx.session;
    this.access = ctx.access;
    this.lang = (key, vars = {}) => ctx.app.lang.get(key, vars, ctx.lang);
    this.view = new View(ctx.app, ctx.req.appName);
  }

  /**
   * 控制器初始化方法（在 Action 执行前自动调用，支持 async）
   */
  async initialize() {}

  assign(name, value) {
    this.view.assign(name, value);
    return this;
  }

  layout(name) {
    this.view.layout(name);
    return this;
  }

  async fetch(template, vars = {}) {
    const tpl = template || `${this.request.controller}/${this.request.action}`;
    return this.view.render(tpl, vars);
  }

  async display(template, vars = {}) {
    const html = await this.fetch(template, vars);
    return this.response.html(html);
  }

  json(data, statusCode = 200) {
    return this.response.json(data, statusCode);
  }

  _wantsJson() {
    if (this.request.isAjax() || this.request.isJson()) return true;
    const accept = String(this.request.header('accept', '') || '').toLowerCase();
    if (accept.includes('application/json')) return true;
    if (this.request.rawPath.startsWith('/api/')) return true;
    if (accept.includes('text/html')) return false;
    return true;
  }

  _resolveJumpTemplate(type) {
    const appCfg = this.app?.config?.app || {};
    const custom = type === 'success' ? appCfg.dispatch_success_tmpl : appCfg.dispatch_error_tmpl;
    if (custom) {
      const customPath = path.isAbsolute(custom) ? custom : path.join(this.app.rootDir, custom);
      if (fs.existsSync(customPath)) return customPath;
    }
    return path.join(FRAMEWORK_VIEW_DIR, 'jump.ejs');
  }

  /**
   * 渲染 Bootstrap 风格跳转提示页（也可直接用于自定义场景）
   */
  async jump({ type = 'success', msg = '操作成功', url = null, wait = 3, code = 0, data = null, statusCode = 200 } = {}) {
    const targetUrl = url ? safeRedirect(url, '/') : '';
    const tpl = this._resolveJumpTemplate(type);
    const html = await ejs.renderFile(tpl, {
      type: type === 'success' ? 'success' : 'error',
      msg,
      targetUrl,
      wait: Number(wait ?? 3),
      code,
      data
    });
    return this.response.html(html, statusCode);
  }

  /**
   * 成功响应：自动识别 JSON 请求 vs 浏览器页面（跳转模板）
   * 兼容：
   *   this.success('发布成功', post)          -> API 返回 { code: 0, msg, data: post }
   *   this.success('保存成功', '/blog', 0, 2) -> 浏览器返回 jump 模板并在 2 秒后跳转 /blog
   */
  success(msg = '操作成功', dataOrUrl = null, code = 0, wait = 3) {
    const isUrlArg = typeof dataOrUrl === 'string';
    const url = isUrlArg ? dataOrUrl : null;
    const data = isUrlArg ? null : dataOrUrl;
    if (this._wantsJson()) {
      const payload = url ? { code, msg, data, url } : { code, msg, data };
      return this.response.json(payload, 200);
    }
    return this.jump({ type: 'success', msg, url, wait, code, data, statusCode: 200 });
  }

  /**
   * 失败响应：自动识别 JSON 请求 vs 浏览器页面（跳转模板）
   * 兼容：
   *   this.error('参数错误', 400)                 -> API 返回 { code: 400, msg, data: null }
   *   this.error('无权限', 403, null, 403)        -> API/页面返回 403
   *   this.error('请先登录', '/login', null, 401) -> 浏览器返回 jump 模板并跳转 /login
   */
  error(msg = '操作失败', codeOrUrl = 1, data = null, statusCode = 200, wait = 3) {
    const isUrlArg = typeof codeOrUrl === 'string';
    const url = isUrlArg ? codeOrUrl : null;
    const code = isUrlArg ? 1 : codeOrUrl;
    if (this._wantsJson()) {
      const payload = url ? { code, msg, data, url } : { code, msg, data };
      return this.response.json(payload, statusCode);
    }
    const httpStatus = statusCode >= 400 && statusCode < 600 ? statusCode : 200;
    return this.jump({ type: 'error', msg, url, wait, code, data, statusCode: httpStatus });
  }

  /**
   * URL 生成（支持命名路由与伪静态后缀）
   */
  url(nameOrPath, params = {}, suffix = undefined) {
    const router = this.app.routers.get(this.request.appName);
    return router ? router.buildUrl(nameOrPath, params, suffix) : nameOrPath;
  }

  redirect(url, statusCode = 302) {
    return this.response.redirect(url, statusCode);
  }

  validate(data, ValidateClass, scene = null, batch = false) {
    const validator = typeof ValidateClass === 'function' ? new ValidateClass() : ValidateClass;
    if (batch) validator.batch(true);
    if (!validator.check(data, scene)) {
      throw new ValidateError(validator.getError());
    }
    return true;
  }

  /**
   * 异步验证（自动注入 this.cache，支持 `captcha` 验证码规则）
   */
  async validateAsync(data, ValidateClass, scene = null, batch = false) {
    const validator = typeof ValidateClass === 'function' ? new ValidateClass() : ValidateClass;
    if (typeof validator.setCache === 'function') validator.setCache(this.cache);
    if (batch) validator.batch(true);
    if (!(await validator.checkAsync(data, scene))) {
      throw new ValidateError(validator.getError());
    }
    return true;
  }

  /**
   * 判断当前请求方法是否匹配
   */
  getMethod() {
    return this.request.method;
  }
}

/**
 * 资源控制器基类（配合 Route.resource 使用，对应 7 个标准 RESTful 操作）
 */
export class ResourceController extends Controller {
  async index() {
    throw new HttpError(501, '未实现资源方法: index (GET /resource)');
  }
  async create() {
    throw new HttpError(501, '未实现资源方法: create (GET /resource/create)');
  }
  async save() {
    throw new HttpError(501, '未实现资源方法: save (POST /resource)');
  }
  async read() {
    throw new HttpError(501, '未实现资源方法: read (GET /resource/:id)');
  }
  async edit() {
    throw new HttpError(501, '未实现资源方法: edit (GET /resource/:id/edit)');
  }
  async update() {
    throw new HttpError(501, '未实现资源方法: update (PUT /resource/:id)');
  }
  async delete() {
    throw new HttpError(501, '未实现资源方法: delete (DELETE /resource/:id)');
  }
}
