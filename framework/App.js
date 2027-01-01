import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL, fileURLToPath } from 'node:url';
import ejs from 'ejs';
import { deepMerge, safeJoin, ucfirst, extractParamNames, HttpError, ValidateError } from './helpers.js';
import { Request } from './Request.js';
import { Response } from './Response.js';
import { Router } from './Router.js';
import { DbManager } from './db/Db.js';
import { bindModelDb } from './Model.js';
import { CacheManager } from './Cache.js';
import { LogManager } from './Log.js';
import { Session } from './Session.js';
import { Access } from './Access.js';
import { LangManager } from './Lang.js';
import { EnvManager } from './Env.js';
import { ConfigManager } from './Config.js';
import { renderTracePanel } from './Trace.js';
import { compose } from './Middleware.js';

const FRAMEWORK_VIEW_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'view');
const STATUS_TITLES = {
  400: '请求参数有误',
  401: '请先登录',
  403: '没有访问权限',
  404: '页面不存在',
  405: '请求方式不支持',
  500: '服务器内部错误',
  501: '功能暂未实现'
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

export class App {
  constructor(rootDir = process.cwd()) {
    this.rootDir = path.resolve(rootDir);
    this.boundApp = null;
    this.env = new EnvManager();
    this.config = new ConfigManager();
    this.db = null;
    this.cache = null;
    this.log = null;
    this.lang = null;
    this._exceptionHandler = null;
    this._sqlTrace = [];
    this.helpers = {};
    this.ext = {};
    this.routers = new Map();
    this.middlewares = [];
    this._booted = false;
    this.server = null;
  }

  bind(appName) {
    this.boundApp = appName;
    return this;
  }

  use(mw) {
    this.middlewares.push(mw);
    return this;
  }

  setExceptionHandler(fn) {
    this._exceptionHandler = typeof fn === 'function' ? fn : null;
    return this;
  }

  async _importIfExists(filePath) {
    if (!fs.existsSync(filePath)) return null;
    return import(pathToFileURL(filePath).href);
  }

  async boot() {
    if (this._booted) return this;
    await this._loadConfigs();
    this.db = new DbManager(this.config.database);
    bindModelDb(this.db);
    this.cache = new CacheManager(this.config.cache);
    this.db.setCache(this.cache);
    this.log = new LogManager(this.config.log);
    this.lang = new LangManager(this.rootDir, this.config.lang);
    await this.lang.load();
    this.db.listen((sql, params, durationMs) => {
      if (this.config.app.debug && this.config.trace?.enable) {
        this._sqlTrace.push({ sql, params, durationMs });
      }
      if (this.config.log?.sql_log) {
        this.log.sql(`${sql} (${durationMs}ms)`, { params });
      }
    });
    await this._loadCommonHelpers();
    await this._loadExtensions();
    await this._loadAppRoutes();
    this._booted = true;
    return this;
  }

  async _loadConfigs() {
    this.env.load(path.join(this.rootDir, '.env'));
    const defaults = {
      app: { debug: true, default_app: 'index', multi_app: true, port: 3000, host: '0.0.0.0' },
      route: {
        url_html_suffix: 'html',
        default_controller: 'index',
        default_action: 'index',
        empty_controller: 'Error',
        request_cache: false,
        request_cache_expire: 60
      },
      view: { view_suffix: '.ejs', tpl_cache: false, layout: null },
      database: { default: 'sqlite', connections: {} },
      cache: { default: 'memory', prefix: 'tpnode:', stores: { memory: { type: 'memory' } } }
    };
    const cfgDir = path.join(this.rootDir, 'config');
    if (fs.existsSync(cfgDir)) {
      for (const file of fs.readdirSync(cfgDir)) {
        if (!file.endsWith('.js')) continue;
        const name = path.basename(file, '.js');
        const mod = await this._importIfExists(path.join(cfgDir, file));
        if (mod?.default) {
          defaults[name] = deepMerge(defaults[name] || {}, mod.default);
        }
      }
    }
    this.config = new ConfigManager(defaults).syncObject();
  }

  async _loadCommonHelpers() {
    const commonFile = path.join(this.rootDir, 'app', 'common.js');
    const mod = await this._importIfExists(commonFile);
    if (mod) {
      this.helpers = { ...(mod.default || {}), ...mod };
      delete this.helpers.default;
      globalThis.tp = { ...(globalThis.tp || {}), fn: this.helpers };
    }
  }

  async _loadExtensions() {
    const extDir = path.join(this.rootDir, 'extend');
    if (!fs.existsSync(extDir)) return;
    for (const file of fs.readdirSync(extDir)) {
      if (!file.endsWith('.js')) continue;
      const name = path.basename(file, '.js');
      const mod = await this._importIfExists(path.join(extDir, file));
      this.ext[name] = mod?.default || mod;
    }
    globalThis.tp = { ...(globalThis.tp || {}), ext: this.ext };
  }

  _listApps() {
    const appDir = path.join(this.rootDir, 'app');
    if (!fs.existsSync(appDir)) return [];
    return fs.readdirSync(appDir).filter((name) => {
      if (name === 'common') return false;
      const full = path.join(appDir, name);
      return fs.statSync(full).isDirectory();
    });
  }

  async _loadAppRoutes() {
    for (const appName of this._listApps()) {
      const router = new Router({ defaultSuffix: this.config.route.url_html_suffix ?? this.config.route.url_suffix ?? '' });
      const routeFile = path.join(this.rootDir, 'app', appName, 'route', 'app.js');
      const mod = await this._importIfExists(routeFile);
      if (typeof mod?.default === 'function') {
        mod.default(router, this);
      }
      this.routers.set(appName, router);
    }
  }

  _serveStatic(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return false;
    const publicDir = path.join(this.rootDir, 'public');
    const rel = req.rawPath;
    if (rel === '/' || (rel.endsWith('.js') && !rel.startsWith('/static/'))) return false;
    const filePath = safeJoin(publicDir, rel);
    if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return false;
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    res.header('Content-Type', mime);
    res._applyHeaders();
    fs.createReadStream(filePath).pipe(res.raw);
    res.sent = true;
    return true;
  }

  _stripSuffix(rawPath) {
    const suffixCfg = this.config.route.url_html_suffix;
    const allowed = Array.isArray(suffixCfg)
      ? suffixCfg
      : suffixCfg ? String(suffixCfg).split('|').map((s) => s.trim()) : [];
    const lastDot = rawPath.lastIndexOf('.');
    const lastSlash = rawPath.lastIndexOf('/');
    if (lastDot > lastSlash && lastDot > -1) {
      const ext = rawPath.slice(lastDot + 1).toLowerCase();
      if (allowed.includes(ext)) {
        return { path: rawPath.slice(0, lastDot) || '/', ext };
      }
    }
    return { path: rawPath || '/', ext: '' };
  }

  _resolveAppAndPath(pathNoExt) {
    const defaultApp = this.config.app.default_app || 'index';
    if (this.boundApp) {
      return { appName: this.boundApp, subPath: pathNoExt || '/' };
    }
    if (!this.config.app.multi_app) {
      return { appName: defaultApp, subPath: pathNoExt || '/' };
    }
    const segs = pathNoExt.split('/').filter(Boolean);
    const apps = this._listApps();
    if (segs.length > 0 && apps.includes(segs[0])) {
      const appName = segs[0];
      const rest = '/' + segs.slice(1).join('/');
      return { appName, subPath: rest || '/' };
    }
    return { appName: defaultApp, subPath: pathNoExt || '/' };
  }

  _resolveControllerMiddlewares(ControllerClass, ctrl, actionName) {
    const rawList = [
      ...(Array.isArray(ControllerClass.middleware) ? ControllerClass.middleware : []),
      ...(Array.isArray(ctrl.middleware) ? ctrl.middleware : [])
    ];
    const resolved = [];
    for (const item of rawList) {
      if (typeof item === 'function') {
        resolved.push(item);
      } else if (item && typeof item === 'object') {
        const fn = item.handler || item.middleware;
        if (typeof fn !== 'function') continue;
        if (Array.isArray(item.only) && !item.only.includes(actionName)) continue;
        if (Array.isArray(item.except) && item.except.includes(actionName)) continue;
        resolved.push(fn);
      }
    }
    return resolved;
  }

  /**
   * 按形参名自动绑定参数（兼容 (req, res) 与 (id, page = 1) 两种写法）
   */
  _bindActionArgs(fn, ctx) {
    const names = extractParamNames(fn);
    if (names.length === 0) return [ctx.req, ctx.res];
    return names.map((name) => {
      if (name === 'req') return ctx.req;
      if (name === 'res') return ctx.res;
      if (name === 'ctx') return ctx;
      return ctx.req.param(name);
    });
  }

  _resolveRequestCacheConfig(req, matchedRule) {
    if (!req.isGet()) return null;
    const ruleCache = matchedRule?._cache;
    if (ruleCache) {
      const key = typeof ruleCache.key === 'function'
        ? ruleCache.key(req)
        : ruleCache.key || `req:${req.appName}:${req.url}`;
      return { ttl: ruleCache.ttl, key };
    }
    if (this.config.route.request_cache) {
      return {
        ttl: Number(this.config.route.request_cache_expire || 60),
        key: `req:${req.appName}:${req.url}`
      };
    }
    return null;
  }

  async _dispatch(ctx) {
    const { req, res } = ctx;
    const { path: pathNoExt, ext } = this._stripSuffix(req.rawPath);
    req.path = pathNoExt;
    req.ext = ext;

    const { appName, subPath } = this._resolveAppAndPath(pathNoExt);
    req.appName = appName;

    const router = this.routers.get(appName);
    let matchedRule = null;
    let handler = null;
    let routeMws = [];

    if (router) {
      const matched = router.match(req.method, subPath, ext, req);
      if (matched) {
        matchedRule = matched.rule;
        req.setRouteParams(matched.params);
        handler = matched.rule.handler;
        routeMws = matched.rule._middlewares;
      }
    }

    // 跨域请求 CORS 头与 OPTIONS 预检处理
    if (matchedRule?._cors) {
      const cors = matchedRule._cors;
      res.header('Access-Control-Allow-Origin', cors.origin);
      res.header('Access-Control-Allow-Methods', cors.methods);
      res.header('Access-Control-Allow-Headers', cors.headers);
      if (cors.credentials) res.header('Access-Control-Allow-Credentials', 'true');
      if (req.isOptions()) {
        return res.code(204).send('');
      }
    }

    // 路由验证
    if (matchedRule?._validate) {
      const { ValidateClass, scene, batch } = matchedRule._validate;
      const validator = typeof ValidateClass === 'function' ? new ValidateClass() : ValidateClass;
      if (batch) validator.batch(true);
      if (!validator.check(req.param(), scene)) {
        throw new ValidateError(validator.getError());
      }
    }

    // 请求缓存读取（ETag / 304 + 服务端缓存）
    const cacheCfg = this._resolveRequestCacheConfig(req, matchedRule);
    if (cacheCfg) {
      const cached = await this.cache.get(cacheCfg.key);
      if (cached) {
        res.header('X-Request-Cache', 'HIT');
        res.header('ETag', cached.etag);
        res.header('Cache-Control', `public, max-age=${cacheCfg.ttl}`);
        if (req.header('if-none-match') === cached.etag) {
          return res.notModified();
        }
        return res.code(cached.status || 200).send(cached.body, cached.contentType);
      }
      res.header('X-Request-Cache', 'MISS');
    }

    const executeAndMaybeCache = async (runFn) => {
      await runFn();
      if (cacheCfg && res.sent && res._status === 200 && res.lastBody !== null) {
        const bodyStr = typeof res.lastBody === 'string' ? res.lastBody : String(res.lastBody);
        const etag = `"${crypto.createHash('md5').update(bodyStr).digest('hex')}"`;
        await this.cache.set(cacheCfg.key, {
          status: res._status,
          body: bodyStr,
          contentType: res.lastContentType || 'text/html; charset=utf-8',
          etag
        }, cacheCfg.ttl);
      }
    };

    if (!matchedRule && router?._missHandler) {
      handler = router._missHandler;
    }

    if (typeof handler === 'function') {
      const runner = compose(routeMws);
      return executeAndMaybeCache(() => runner(ctx, async () => {
        const result = await handler(req, res, ctx);
        if (!res.sent && result !== undefined) {
          if (typeof result === 'object') res.json(result);
          else res.html(String(result));
        }
      }));
    }

    let controllerName = this.config.route.default_controller || 'index';
    let actionName = this.config.route.default_action || 'index';

    if (typeof handler === 'string') {
      const [c, a] = handler.split('/').filter(Boolean);
      controllerName = c || controllerName;
      actionName = a || actionName;
    } else {
      const segs = subPath.split('/').filter(Boolean);
      if (segs.length >= 1) controllerName = segs[0];
      if (segs.length >= 2) actionName = segs[1];
    }

    req.controller = controllerName;
    req.action = actionName;

    let isEmptyController = false;
    let ctrlFile = path.join(this.rootDir, 'app', appName, 'controller', `${ucfirst(controllerName)}.js`);

    if (!fs.existsSync(ctrlFile)) {
      const emptyCtrlName = this.config.route.empty_controller || 'Error';
      const emptyCtrlFile = path.join(this.rootDir, 'app', appName, 'controller', `${ucfirst(emptyCtrlName)}.js`);
      if (fs.existsSync(emptyCtrlFile)) {
        ctrlFile = emptyCtrlFile;
        isEmptyController = true;
      } else {
        throw new HttpError(404, `控制器不存在: ${appName}/controller/${ucfirst(controllerName)}.js`);
      }
    }

    const mod = await this._importIfExists(ctrlFile);
    const ControllerClass = mod?.default;
    if (typeof ControllerClass !== 'function') {
      throw new HttpError(500, `控制器必须默认导出一个类: ${path.basename(ctrlFile)}`);
    }

    const ctrl = new ControllerClass(ctx);
    const ctrlMws = this._resolveControllerMiddlewares(ControllerClass, ctrl, actionName);
    const runner = compose([...routeMws, ...ctrlMws]);

    return executeAndMaybeCache(() => runner(ctx, async () => {
      if (typeof ctrl.initialize === 'function') {
        await ctrl.initialize();
        if (res.sent) return;
      }

      let result;
      if (isEmptyController) {
        if (typeof ctrl[actionName] === 'function') {
          const args = this._bindActionArgs(ctrl[actionName], ctx);
          result = await ctrl[actionName](...args);
        } else if (typeof ctrl.index === 'function') {
          result = await ctrl.index(controllerName, actionName);
        } else {
          throw new HttpError(404, `空控制器未实现 index() 方法`);
        }
      } else if (typeof ctrl[actionName] === 'function') {
        const args = this._bindActionArgs(ctrl[actionName], ctx);
        result = await ctrl[actionName](...args);
      } else if (typeof ctrl.emptyAction === 'function') {
        result = await ctrl.emptyAction(actionName);
      } else {
        throw new HttpError(404, `操作方法不存在: ${ucfirst(controllerName)}.${actionName}()`);
      }

      if (!res.sent && result !== undefined) {
        if (typeof result === 'object') res.json(result);
        else res.html(String(result));
      }
    }));
  }

  _resolveErrorTemplate(status) {
    const appCfg = this.config.app || {};
    const statusMap = appCfg.http_exception_template || {};
    const candidate = statusMap[status] || statusMap[String(status)] || appCfg.exception_tmpl;
    if (candidate) {
      const full = path.isAbsolute(candidate) ? candidate : path.join(this.rootDir, candidate);
      if (fs.existsSync(full)) return full;
    }
    return path.join(FRAMEWORK_VIEW_DIR, 'error.ejs');
  }

  async _renderErrorPage(res, req, status, message, err = null) {
    const debug = Boolean(this.config.app.debug);
    const title = STATUS_TITLES[status] || '系统提示';
    const tpl = this._resolveErrorTemplate(status);
    try {
      const html = await ejs.renderFile(tpl, {
        status,
        title,
        msg: message || title,
        isDebug: debug,
        stack: debug ? (err?.stack || '') : '',
        reqInfo: req ? `${req.method} ${req.url}` : ''
      });
      return res.html(html, status);
    } catch {
      return res.html(`<h1>${status} - ${title}</h1><p>${message || ''}</p>`, status);
    }
  }

  async _handleError(err, ctx) {
    if (err?._handled || ctx.res.sent) return;
    const { req, res } = ctx;
    const status = err.status || 500;
    if (this.log) {
      this.log.error(`${status} ${req.method} ${req.url} - ${err.message}`);
    }
    if (this._exceptionHandler) {
      return this._exceptionHandler(err, ctx);
    }
    const debug = Boolean(this.config.app.debug);
    const accept = String(req.header('accept', '') || '').toLowerCase();
    if (req.isAjax() || req.isJson() || accept.includes('application/json')) {
      return res.json({
        code: status,
        msg: err.message || 'Server Error',
        errors: err.errors || undefined,
        stack: debug ? err.stack : undefined
      }, status);
    }
    return this._renderErrorPage(res, req, status, err.message || STATUS_TITLES[status] || '系统错误', err);
  }

  async handleRequest(rawReq, rawRes) {
    await this.boot();
    const req = new Request(rawReq, this);
    const res = new Response(rawRes);
    const session = new Session(req, res, this.cache, this.config.session);
    const activeLang = this.lang.detect(req);
    const ctx = { req, res, app: this, session, lang: activeLang };
    const access = new Access(ctx);
    ctx.access = access;
    req.access = access;
    const reqStart = Date.now();
    const sqlStartIdx = this._sqlTrace.length;

    res.onBeforeSend((response) => {
      if (
        this.config.app.debug &&
        this.config.trace?.enable &&
        typeof response.lastBody === 'string' &&
        String(response.lastContentType).includes('text/html') &&
        response.lastBody.includes('</body>')
      ) {
        const panel = renderTracePanel({
          req,
          durationMs: Date.now() - reqStart,
          sqls: this._sqlTrace.slice(sqlStartIdx),
          memoryMb: process.memoryUsage().rss / 1024 / 1024
        });
        response.lastBody = response.lastBody.replace('</body>', `${panel}</body>`);
      }
    });

    try {
      if (this._serveStatic(req, res)) return;
      await req.parseBody();
      const runner = compose(this.middlewares);
      await runner(ctx, () => this._dispatch(ctx));
      if (!res.sent) {
        const accept = String(req.header('accept', '') || '').toLowerCase();
        if (req.isAjax() || req.isJson() || accept.includes('application/json')) {
          res.json({ code: 404, msg: '404 Not Found', data: null }, 404);
        } else {
          await this._renderErrorPage(res, req, 404, `未找到请求的页面：${req.rawPath}`);
        }
      }
    } catch (err) {
      await this._handleError(err, ctx);
    }
  }

  async run(port, host) {
    await this.boot();
    const p = port ?? this.config.app.port ?? 3000;
    const h = host ?? this.config.app.host ?? '0.0.0.0';
    this.server = http.createServer((req, res) => this.handleRequest(req, res));
    return new Promise((resolve) => {
      this.server.listen(p, h, () => {
        console.log(`TPNode 已启动 [${this.boundApp || '多应用单入口'}]: http://${h === '0.0.0.0' ? '127.0.0.1' : h}:${p}`);
        resolve(this.server);
      });
    });
  }
}
