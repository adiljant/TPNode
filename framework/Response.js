import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DOWNLOAD_MIMES = {
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml'
};

function toXmlValue(obj, rootName = 'tpnode') {
  const serialize = (val) => {
    if (val === null || val === undefined) return '';
    if (Array.isArray(val)) {
      return val.map((item) => `<item>${serialize(item)}</item>`).join('');
    }
    if (typeof val === 'object') {
      return Object.entries(val)
        .map(([k, v]) => `<${k}>${serialize(v)}</${k}>`)
        .join('');
    }
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  };
  return `<?xml version="1.0" encoding="utf-8"?><${rootName}>${serialize(obj)}</${rootName}>`;
}

export class Response {
  constructor(rawRes) {
    this.raw = rawRes;
    this._status = 200;
    this._headers = {};
    this._cookies = [];
    this._beforeSend = [];
    this._data = null;
    this.lastBody = null;
    this.lastContentType = '';
    this.sent = false;
  }

  onBeforeSend(fn) {
    if (typeof fn === 'function') this._beforeSend.push(fn);
    return this;
  }

  // ===== 响应参数 =====
  code(statusCode) {
    this._status = Number(statusCode) || 200;
    return this;
  }

  status(statusCode) {
    return this.code(statusCode);
  }

  getCode() {
    return this._status;
  }

  data(val) {
    this._data = val;
    return this;
  }

  getContent() {
    return this.lastBody;
  }

  header(name, value) {
    if (typeof name === 'object' && name !== null) {
      for (const [k, v] of Object.entries(name)) {
        this._headers[k] = v;
      }
    } else {
      this._headers[name] = value;
    }
    return this;
  }

  getHeader(name) {
    if (name === undefined) return { ...this._headers };
    const lower = String(name).toLowerCase();
    for (const [k, v] of Object.entries(this._headers)) {
      if (k.toLowerCase() === lower) return v;
    }
    return undefined;
  }

  contentType(type, charset = 'utf-8') {
    const val = charset && !String(type).includes('charset=')
      ? `${type}; charset=${charset}`
      : String(type);
    this._headers['Content-Type'] = val;
    return this;
  }

  cookie(name, value, options = {}) {
    const parts = [`${name}=${encodeURIComponent(value)}`];
    if (options.maxAge !== undefined) parts.push(`Max-Age=${options.maxAge}`);
    if (options.expires instanceof Date) parts.push(`Expires=${options.expires.toUTCString()}`);
    parts.push(`Path=${options.path || '/'}`);
    if (options.domain) parts.push(`Domain=${options.domain}`);
    if (options.httpOnly) parts.push('HttpOnly');
    if (options.secure) parts.push('Secure');
    if (options.sameSite) parts.push(`SameSite=${options.sameSite}`);
    this._cookies.push(parts.join('; '));
    return this;
  }

  clearCookie(name, options = {}) {
    return this.cookie(name, '', { ...options, maxAge: 0, expires: new Date(0) });
  }

  cacheControl(value) {
    this._headers['Cache-Control'] = value;
    return this;
  }

  expires(secondsOrDate) {
    const date = secondsOrDate instanceof Date
      ? secondsOrDate
      : new Date(Date.now() + Number(secondsOrDate) * 1000);
    this._headers['Expires'] = date.toUTCString();
    return this;
  }

  lastModified(date) {
    const d = date instanceof Date ? date : new Date(date);
    this._headers['Last-Modified'] = d.toUTCString();
    return this;
  }

  eTag(value) {
    this._headers['ETag'] = value;
    return this;
  }

  allowCache(allow = true, maxAge = 3600) {
    if (allow) {
      this._headers['Cache-Control'] = `public, max-age=${maxAge}`;
    } else {
      this._headers['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0';
      this._headers['Pragma'] = 'no-cache';
    }
    return this;
  }

  _applyHeaders() {
    if (this.raw.headersSent) return;
    for (const fn of this._beforeSend) {
      try { fn(this); } catch {}
    }
    this.raw.statusCode = this._status;
    for (const [k, v] of Object.entries(this._headers)) {
      this.raw.setHeader(k, v);
    }
    if (this._cookies.length > 0) {
      this.raw.setHeader('Set-Cookie', this._cookies);
    }
  }

  // ===== 响应输出 =====
  send(body = '', contentType = 'text/plain; charset=utf-8') {
    if (this.sent || this.raw.writableEnded) return this;
    if (!this._headers['Content-Type']) {
      this._headers['Content-Type'] = contentType;
    }
    this.lastBody = body;
    this.lastContentType = this._headers['Content-Type'];
    this._applyHeaders();
    this.raw.end(this.lastBody);
    this.sent = true;
    return this;
  }

  html(content, statusCode) {
    if (statusCode) this._status = statusCode;
    return this.send(String(content), 'text/html; charset=utf-8');
  }

  text(content, statusCode) {
    if (statusCode) this._status = statusCode;
    return this.send(String(content), 'text/plain; charset=utf-8');
  }

  json(data, statusCode) {
    if (statusCode) this._status = statusCode;
    this._headers['Content-Type'] = 'application/json; charset=utf-8';
    return this.send(JSON.stringify(data));
  }

  jsonp(data, callbackName = 'callback', statusCode) {
    if (statusCode) this._status = statusCode;
    const safeCb = String(callbackName).replace(/[^a-zA-Z0-9_$.]/g, '') || 'callback';
    this._headers['Content-Type'] = 'application/javascript; charset=utf-8';
    return this.send(`typeof ${safeCb} === 'function' && ${safeCb}(${JSON.stringify(data)});`);
  }

  xml(data, rootName = 'tpnode', statusCode) {
    if (statusCode) this._status = statusCode;
    this._headers['Content-Type'] = 'application/xml; charset=utf-8';
    const body = typeof data === 'string' && data.trim().startsWith('<')
      ? data
      : toXmlValue(data, rootName);
    return this.send(body);
  }

  notModified() {
    this._status = 304;
    this._applyHeaders();
    this.raw.end();
    this.sent = true;
    return this;
  }

  // ===== 重定向 =====
  redirect(url, statusCode = 302) {
    this._status = statusCode;
    this._headers['Location'] = url;
    this._applyHeaders();
    this.raw.end();
    this.sent = true;
    return this;
  }

  redirectBack(req, fallback = '/', statusCode = 302) {
    const target = req?.referer?.() || fallback;
    return this.redirect(target, statusCode);
  }

  // ===== 文件下载 =====
  download(filePath, filename, options = {}) {
    const abs = path.resolve(filePath);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
      return this.code(404).text('文件不存在');
    }
    const stat = fs.statSync(abs);
    const outName = filename || path.basename(abs);
    const ext = path.extname(outName).toLowerCase();
    const mime = options.mimeType || DOWNLOAD_MIMES[ext] || 'application/octet-stream';
    const disposition = options.force === false ? 'inline' : 'attachment';
    const dlName = encodeURIComponent(outName);

    this._headers['Content-Type'] = mime;
    this._headers['Content-Length'] = stat.size;
    this._headers['Content-Disposition'] = `${disposition}; filename*=UTF-8''${dlName}`;
    if (options.expire) this.expires(options.expire);
    if (!this._headers['ETag']) {
      this._headers['ETag'] = `"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
    }

    this._applyHeaders();
    fs.createReadStream(abs).pipe(this.raw);
    this.sent = true;
    return this;
  }

  /**
   * 直接下载内存中的字符串 / Buffer 数据（类似 ThinkPHP download($data, 'a.txt', true)）
   */
  downloadData(content, filename = 'download.txt', options = {}) {
    const buf = Buffer.isBuffer(content) ? content : Buffer.from(String(content), 'utf8');
    const ext = path.extname(filename).toLowerCase();
    const mime = options.mimeType || DOWNLOAD_MIMES[ext] || 'application/octet-stream';
    const disposition = options.force === false ? 'inline' : 'attachment';
    const dlName = encodeURIComponent(filename);

    this._headers['Content-Type'] = mime;
    this._headers['Content-Length'] = buf.length;
    this._headers['Content-Disposition'] = `${disposition}; filename*=UTF-8''${dlName}`;
    this._headers['ETag'] = `"${crypto.createHash('md5').update(buf).digest('hex')}"`;
    if (options.expire) this.expires(options.expire);

    this.lastBody = buf;
    this.lastContentType = mime;
    this._applyHeaders();
    this.raw.end(buf);
    this.sent = true;
    return this;
  }
}
