import querystring from 'node:querystring';
import fs from 'node:fs';
import path from 'node:path';

export class Request {
  constructor(rawReq, app) {
    this.raw = rawReq;
    this.app = app;
    this.method = (rawReq.method || 'GET').toUpperCase();
    this.url = rawReq.url || '/';
    this._timestamp = Date.now();

    const qIdx = this.url.indexOf('?');
    this.rawPath = qIdx >= 0 ? this.url.slice(0, qIdx) : this.url;
    const qStr = qIdx >= 0 ? this.url.slice(qIdx + 1) : '';
    this._query = querystring.parse(qStr);
    this._body = {};
    this._files = {};
    this._rawBody = '';
    this._routeParams = {};
    this._cookies = this._parseCookies(rawReq.headers?.cookie || '');
    this._globalFilter = null;

    this.path = this.rawPath;
    this.ext = '';
    this.appName = '';
    this.controller = '';
    this.action = '';
  }

  _parseCookies(cookieHeader) {
    const cookies = {};
    if (!cookieHeader) return cookies;
    for (const part of cookieHeader.split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        cookies[k] = decodeURIComponent(v);
      } catch {
        cookies[k] = v;
      }
    }
    return cookies;
  }

  _applyFilter(val, filter) {
    const f = filter ?? this._globalFilter;
    if (!f || val === undefined || val === null) return val;
    const list = Array.isArray(f) ? f : [f];
    let out = val;
    for (const fn of list) {
      if (typeof fn === 'function') {
        out = Array.isArray(out) ? out.map(fn) : fn(out);
      } else if (fn === 'trim' && typeof out === 'string') {
        out = out.trim();
      } else if (fn === 'int' || fn === 'd') {
        out = parseInt(out, 10) || 0;
      } else if (fn === 'float' || fn === 'f') {
        out = parseFloat(out) || 0;
      } else if (fn === 'lower' && typeof out === 'string') {
        out = out.toLowerCase();
      } else if (fn === 'upper' && typeof out === 'string') {
        out = out.toUpperCase();
      }
    }
    return out;
  }

  /**
   * 设置全局输入过滤（类似 ThinkPHP Request::filter）
   */
  filter(fn) {
    this._globalFilter = fn;
    return this;
  }

  async parseBody() {
    if (['GET', 'HEAD', 'OPTIONS'].includes(this.method)) return;
    const contentType = (this.header('content-type') || '').toLowerCase();
    const chunks = [];
    for await (const chunk of this.raw) {
      chunks.push(chunk);
    }
    const rawBuf = Buffer.concat(chunks);
    if (rawBuf.length === 0) return;

    if (contentType.includes('multipart/form-data')) {
      const m = this.contentType().match(/boundary=(?:"([^"]+)"|([^;]+))/i);
      if (m) {
        this._parseMultipart(rawBuf, (m[1] || m[2]).trim());
      }
      return;
    }

    this._rawBody = rawBuf.toString('utf8');
    if (contentType.includes('application/json')) {
      try {
        this._body = JSON.parse(this._rawBody);
      } catch {
        this._body = {};
      }
    } else if (contentType.includes('application/x-www-form-urlencoded')) {
      this._body = querystring.parse(this._rawBody);
    } else {
      this._body = { _raw: this._rawBody };
    }
  }

  _parseMultipart(rawBuf, boundary) {
    const boundaryBuf = Buffer.from(`--${boundary}`);
    const sepBuf = Buffer.from('\r\n\r\n');
    let start = rawBuf.indexOf(boundaryBuf);
    while (start !== -1) {
      start += boundaryBuf.length;
      if (rawBuf[start] === 0x2d && rawBuf[start + 1] === 0x2d) break; // --
      if (rawBuf[start] === 0x0d && rawBuf[start + 1] === 0x0a) start += 2;
      const next = rawBuf.indexOf(boundaryBuf, start);
      if (next === -1) break;
      let part = rawBuf.subarray(start, next);
      if (part.length >= 2 && part[part.length - 2] === 0x0d && part[part.length - 1] === 0x0a) {
        part = part.subarray(0, part.length - 2);
      }
      const headerEnd = part.indexOf(sepBuf);
      if (headerEnd !== -1) {
        const headerStr = part.subarray(0, headerEnd).toString('utf8');
        const bodyBuf = part.subarray(headerEnd + 4);
        const nameMatch = headerStr.match(/name="([^"]+)"/i);
        const fileMatch = headerStr.match(/filename="([^"]*)"/i);
        const mimeMatch = headerStr.match(/Content-Type:\s*([^\r\n]+)/i);
        if (nameMatch) {
          const fieldName = nameMatch[1];
          if (fileMatch && fileMatch[1]) {
            const originalName = path.basename(fileMatch[1]);
            const fileObj = {
              fieldName,
              originalName,
              ext: path.extname(originalName).replace(/^\./, '').toLowerCase(),
              mimeType: mimeMatch ? mimeMatch[1].trim() : 'application/octet-stream',
              size: bodyBuf.length,
              buffer: bodyBuf,
              move(destDir, newName) {
                fs.mkdirSync(destDir, { recursive: true });
                const targetName = newName || originalName;
                const fullPath = path.join(destDir, targetName);
                fs.writeFileSync(fullPath, bodyBuf);
                return fullPath;
              }
            };
            this._files[fieldName] = fileObj;
          } else {
            this._body[fieldName] = bodyBuf.toString('utf8');
          }
        }
      }
      start = next;
    }
  }

  file(name) {
    if (name === undefined) return { ...this._files };
    return this._files[name] || null;
  }

  /** 获取原始请求体文本 */
  getContent() {
    return this._rawBody;
  }

  setRouteParams(params = {}) {
    this._routeParams = { ...params };
  }

  // ===== 请求信息 =====
  time(ms = false) {
    return ms ? this._timestamp : Math.floor(this._timestamp / 1000);
  }

  isSsl() {
    const proto = String(this.header('x-forwarded-proto', '')).toLowerCase();
    return Boolean(this.raw.socket?.encrypted) || proto === 'https';
  }

  scheme() {
    return this.isSsl() ? 'https' : 'http';
  }

  host() {
    return this.header('x-forwarded-host') || this.header('host', 'localhost');
  }

  domain() {
    return `${this.scheme()}://${this.host()}`;
  }

  port() {
    const h = String(this.host());
    const idx = h.lastIndexOf(':');
    if (idx > -1) return Number(h.slice(idx + 1));
    return this.raw.socket?.localPort || (this.isSsl() ? 443 : 80);
  }

  protocol() {
    return `HTTP/${this.raw.httpVersion || '1.1'}`;
  }

  baseUrl() {
    return this.rawPath;
  }

  fullUrl() {
    return `${this.domain()}${this.url}`;
  }

  pathinfo() {
    return this.path.replace(/^\/+/, '');
  }

  subDomain() {
    const hostname = String(this.host()).split(':')[0];
    const parts = hostname.split('.');
    return parts.length > 2 ? parts.slice(0, -2).join('.') : '';
  }

  ip() {
    const fwd = this.header('x-forwarded-for');
    if (fwd) return String(fwd).split(',')[0].trim();
    return this.raw.socket?.remoteAddress || '127.0.0.1';
  }

  // ===== 输入变量 =====
  _readSource(source, name, defaultValue, filter) {
    if (name === undefined) {
      const copy = {};
      for (const [k, v] of Object.entries(source)) {
        copy[k] = this._applyFilter(v, filter);
      }
      return copy;
    }
    const val = source[name] !== undefined ? source[name] : defaultValue;
    return this._applyFilter(val, filter);
  }

  get(name, defaultValue = undefined, filter = undefined) {
    return this._readSource(this._query, name, defaultValue, filter);
  }

  post(name, defaultValue = undefined, filter = undefined) {
    return this._readSource(this._body, name, defaultValue, filter);
  }

  put(name, defaultValue = undefined, filter = undefined) {
    return this._readSource(this._body, name, defaultValue, filter);
  }

  delete(name, defaultValue = undefined, filter = undefined) {
    return this._readSource({ ...this._query, ...this._body, ...this._routeParams }, name, defaultValue, filter);
  }

  route(name, defaultValue = undefined, filter = undefined) {
    return this._readSource(this._routeParams, name, defaultValue, filter);
  }

  param(name, defaultValue = undefined, filter = undefined) {
    const all = { ...this._query, ...this._body, ...this._routeParams };
    return this._readSource(all, name, defaultValue, filter);
  }

  has(name, type = 'param') {
    const src = type === 'get' ? this._query
      : type === 'post' ? this._body
      : type === 'route' ? this._routeParams
      : type === 'cookie' ? this._cookies
      : type === 'header' ? (this.raw.headers || {})
      : { ...this._query, ...this._body, ...this._routeParams };
    const key = type === 'header' ? String(name).toLowerCase() : name;
    return Object.prototype.hasOwnProperty.call(src, key) && src[key] !== undefined;
  }

  only(fields = [], type = 'param', defaultValue = undefined) {
    const list = Array.isArray(fields) ? fields : [fields];
    const src = type === 'get' ? this.get()
      : type === 'post' ? this.post()
      : type === 'route' ? this.route()
      : this.param();
    const out = {};
    for (const f of list) {
      out[f] = src[f] !== undefined ? src[f] : defaultValue;
    }
    return out;
  }

  except(fields = [], type = 'param') {
    const exclude = new Set(Array.isArray(fields) ? fields : [fields]);
    const src = type === 'get' ? this.get()
      : type === 'post' ? this.post()
      : type === 'route' ? this.route()
      : this.param();
    const out = {};
    for (const [k, v] of Object.entries(src)) {
      if (!exclude.has(k)) out[k] = v;
    }
    return out;
  }

  // ===== HTTP 头信息 & Cookie =====
  header(name, defaultValue = undefined) {
    const headers = this.raw.headers || {};
    if (name === undefined) return { ...headers };
    return headers[String(name).toLowerCase()] ?? defaultValue;
  }

  headers() {
    return this.header();
  }

  userAgent() {
    return String(this.header('user-agent', ''));
  }

  referer() {
    return String(this.header('referer', ''));
  }

  contentType() {
    return String(this.header('content-type', ''));
  }

  accept() {
    return String(this.header('accept', ''));
  }

  bearerToken() {
    const auth = String(this.header('authorization', ''));
    const m = auth.match(/^Bearer\s+(.+)$/i);
    return m ? m[1].trim() : '';
  }

  cookie(name, defaultValue = undefined) {
    if (name === undefined) return { ...this._cookies };
    return this._cookies[name] ?? defaultValue;
  }

  // ===== 伪静态后缀 =====
  getExt() {
    return this.ext;
  }

  hasExt() {
    return this.ext !== '';
  }

  isExt(suffix) {
    const list = Array.isArray(suffix) ? suffix : [suffix];
    return list.map((s) => String(s).replace(/^\./, '').toLowerCase()).includes(this.ext);
  }

  // ===== 请求类型判断 =====
  isGet() { return this.method === 'GET'; }
  isPost() { return this.method === 'POST'; }
  isPut() { return this.method === 'PUT'; }
  isDelete() { return this.method === 'DELETE'; }
  isPatch() { return this.method === 'PATCH'; }
  isHead() { return this.method === 'HEAD'; }
  isOptions() { return this.method === 'OPTIONS'; }

  isAjax() {
    const xhr = String(this.header('x-requested-with', '')).toLowerCase();
    const accept = String(this.header('accept', '')).toLowerCase();
    return xhr === 'xmlhttprequest' || accept.includes('application/json');
  }

  isPjax() {
    return Boolean(this.header('x-pjax'));
  }

  isJson() {
    return this.contentType().toLowerCase().includes('application/json');
  }

  isMobile() {
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(this.userAgent());
  }
}
