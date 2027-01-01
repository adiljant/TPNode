class RouteRule {
  constructor(method, pattern, handler, options = {}) {
    this.method = method.toUpperCase();
    this._pattern = pattern.startsWith('/') ? pattern : `/${pattern}`;
    this.handler = handler;
    this._domain = options.domain || null;
    this._ext = options.ext ?? null;
    this._patterns = {};
    this._append = {};
    this._name = null;
    this._httpsOnly = false;
    this._ajaxOnly = false;
    this._cors = options.cors || null;
    this._middlewares = options.middlewares ? [...options.middlewares] : [];
    this._cache = null;
    this._validate = null;
    this.regex = null;
    this.paramNames = [];
    this._compile();
  }

  _compile() {
    this.paramNames = [];
    const normalized = this._pattern === '/' ? '/' : this._pattern.replace(/\/+$/, '');
    const escaped = normalized.replace(/:([a-zA-Z_][a-zA-Z0-9_]*)/g, (_, name) => {
      this.paramNames.push(name);
      const custom = this._patterns[name];
      return custom ? `(${custom})` : '([^/]+)';
    });
    this.regex = new RegExp(`^${escaped}$`);
  }

  /** 变量正则规则：.pattern({ id: '\\d+' }) */
  pattern(rules = {}) {
    Object.assign(this._patterns, rules);
    this._compile();
    return this;
  }

  /** 命名路由（用于 URL 生成） */
  name(routeName) {
    this._name = String(routeName);
    return this;
  }

  /** 附加隐式参数 */
  append(params = {}) {
    Object.assign(this._append, params);
    return this;
  }

  https(flag = true) {
    this._httpsOnly = Boolean(flag);
    return this;
  }

  ajax(flag = true) {
    this._ajaxOnly = Boolean(flag);
    return this;
  }

  ext(suffix) {
    this._ext = suffix;
    return this;
  }

  /** 跨域请求（CORS） */
  allowCrossDomain(options = true) {
    if (options === false) {
      this._cors = null;
    } else if (options === true) {
      this._cors = {
        origin: '*',
        methods: 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
        headers: 'Content-Type, Authorization, X-Requested-With'
      };
    } else {
      this._cors = {
        origin: options.origin || '*',
        methods: options.methods || 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
        headers: options.headers || 'Content-Type, Authorization, X-Requested-With',
        credentials: Boolean(options.credentials)
      };
    }
    return this;
  }

  middleware(mw) {
    const list = Array.isArray(mw) ? mw : [mw];
    this._middlewares.push(...list);
    return this;
  }

  validate(ValidateClass, scene = null, batch = false) {
    this._validate = { ValidateClass, scene, batch };
    return this;
  }

  cache(ttl = 60, key = null) {
    this._cache = { ttl: Number(ttl) || 60, key };
    return this;
  }

  match(method, pathWithoutExt, actualExt, req = null) {
    const methodMatch = this.method === 'ANY' || this.method === method || (this._cors && method === 'OPTIONS');
    if (!methodMatch) return null;

    if (this._domain && req) {
      const host = String(req.host()).split(':')[0].toLowerCase();
      const target = String(this._domain).toLowerCase();
      if (host !== target && !host.startsWith(`${target}.`)) return null;
    }

    if (this._httpsOnly && req && !req.isSsl()) return null;
    if (this._ajaxOnly && req && !req.isAjax()) return null;

    if (this._ext !== null) {
      const allowed = Array.isArray(this._ext) ? this._ext : [this._ext];
      if (!allowed.includes(actualExt)) return null;
    }

    const clean = pathWithoutExt === '/' ? '/' : pathWithoutExt.replace(/\/+$/, '');
    const m = clean.match(this.regex);
    if (!m) return null;
    const params = { ...this._append };
    this.paramNames.forEach((name, idx) => {
      try {
        params[name] = decodeURIComponent(m[idx + 1]);
      } catch {
        params[name] = m[idx + 1];
      }
    });
    return params;
  }
}

export class Router {
  constructor(options = {}) {
    this.routes = [];
    this._defaultSuffix = this._normalizeDefaultSuffix(options.defaultSuffix);
    this._prefix = '';
    this._domain = null;
    this._cors = null;
    this._middlewares = [];
    this._missHandler = null;
  }

  add(method, pattern, handler) {
    const full = `${this._prefix}${pattern.startsWith('/') ? pattern : `/${pattern}`}`.replace(/\/+/g, '/');
    const rule = new RouteRule(method, full, handler, {
      domain: this._domain,
      cors: this._cors,
      middlewares: this._middlewares
    });
    this.routes.push(rule);
    return rule;
  }

  rule(pattern, handler, method = 'ANY') { return this.add(method, pattern, handler); }
  get(pattern, handler) { return this.add('GET', pattern, handler); }
  post(pattern, handler) { return this.add('POST', pattern, handler); }
  put(pattern, handler) { return this.add('PUT', pattern, handler); }
  delete(pattern, handler) { return this.add('DELETE', pattern, handler); }
  patch(pattern, handler) { return this.add('PATCH', pattern, handler); }
  options(pattern, handler) { return this.add('OPTIONS', pattern, handler); }
  any(pattern, handler) { return this.add('ANY', pattern, handler); }

  /** 重定向快捷路由 */
  redirect(pattern, targetUrl, statusCode = 302) {
    return this.any(pattern, (req, res) => res.redirect(targetUrl, statusCode));
  }

  /** MISS 路由（当前应用未匹配到路由时兜底） */
  miss(handler) {
    this._missHandler = handler;
    return this;
  }

  /** 域名 / 子域名路由 */
  domain(hostOrSubdomain, fn) {
    const prev = this._domain;
    this._domain = hostOrSubdomain;
    fn(this);
    this._domain = prev;
    return this;
  }

  /** 路由分组 */
  group(prefix, fn, middlewares = []) {
    const prevPrefix = this._prefix;
    const prevMw = [...this._middlewares];
    this._prefix = `${prevPrefix}/${prefix}`.replace(/\/+/g, '/');
    this._middlewares = [...prevMw, ...(Array.isArray(middlewares) ? middlewares : [middlewares])];
    fn(this);
    this._prefix = prevPrefix;
    this._middlewares = prevMw;
    return this;
  }

  /** 资源路由（自动生成 7 条 RESTful 规则） */
  resource(name, controller) {
    this.get(`/${name}`, `${controller}/index`);
    this.get(`/${name}/create`, `${controller}/create`);
    this.post(`/${name}`, `${controller}/save`);
    this.get(`/${name}/:id`, `${controller}/read`);
    this.get(`/${name}/:id/edit`, `${controller}/edit`);
    this.put(`/${name}/:id`, `${controller}/update`);
    this.delete(`/${name}/:id`, `${controller}/delete`);
    return this;
  }

  /**
   * URL 生成：支持按路由名或路径模板填充参数并自动拼装伪静态后缀
   */
  _normalizeDefaultSuffix(cfg) {
    if (!cfg) return '';
    if (Array.isArray(cfg)) return String(cfg[0] || '').trim().replace(/^\./, '');
    const first = String(cfg).split('|')[0];
    return first ? first.trim().replace(/^\./, '') : '';
  }

  buildUrl(nameOrPath, params = {}, suffix = undefined) {
    const named = this.routes.find((r) => r._name === nameOrPath);
    let url = named ? named._pattern : (nameOrPath.startsWith('/') ? nameOrPath : `/${nameOrPath}`);
    const query = {};
    for (const [k, v] of Object.entries(params || {})) {
      const token = `:${k}`;
      if (url.includes(token)) {
        url = url.replace(token, encodeURIComponent(String(v)));
      } else {
        query[k] = v;
      }
    }
    let resolvedSuffix = '';
    if (suffix === undefined || suffix === true) {
      resolvedSuffix = this._defaultSuffix;
    } else if (suffix !== false && suffix !== null && suffix !== '') {
      resolvedSuffix = String(suffix).trim().replace(/^\./, '');
    }
    const lastSlash = url.lastIndexOf('/');
    const hasExt = url.lastIndexOf('.') > lastSlash;
    if (resolvedSuffix && url !== '/' && !url.endsWith('/') && !(suffix === undefined && hasExt)) {
      url = `${url}.${resolvedSuffix}`;
    }
    const qStr = new URLSearchParams(query).toString();
    return qStr ? `${url}?${qStr}` : url;
  }

  match(method, pathWithoutExt, actualExt, req = null) {
    for (const rule of this.routes) {
      const params = rule.match(method, pathWithoutExt, actualExt, req);
      if (params !== null) return { rule, params };
    }
    return null;
  }
}
