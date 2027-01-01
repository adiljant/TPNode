import path from 'node:path';

export function isPlainObject(val) {
  return val !== null && typeof val === 'object' && !Array.isArray(val) && val.constructor === Object;
}

export function deepMerge(target = {}, ...sources) {
  const out = { ...target };
  for (const src of sources) {
    if (!src || typeof src !== 'object') continue;
    for (const [k, v] of Object.entries(src)) {
      if (isPlainObject(v) && isPlainObject(out[k])) {
        out[k] = deepMerge(out[k], v);
      } else {
        out[k] = v;
      }
    }
  }
  return out;
}

export function env(key, defaultValue = undefined) {
  const val = process.env[key];
  if (val === undefined) return defaultValue;
  if (val === 'true') return true;
  if (val === 'false') return false;
  if (val === 'null') return null;
  if (/^-?\d+(\.\d+)?$/.test(val)) return Number(val);
  return val;
}

export function ucfirst(str = '') {
  return str ? str[0].toUpperCase() + str.slice(1) : '';
}

export function snakeCase(str = '') {
  return str
    .replace(/([A-Z])/g, '_$1')
    .replace(/^_/, '')
    .toLowerCase();
}

export function camelCase(str = '') {
  return str.replace(/_([a-z])/g, (_, ch) => ch.toUpperCase());
}

export function safeJoin(base, target) {
  const resolvedBase = path.resolve(base);
  const resolvedTarget = path.resolve(resolvedBase, target.replace(/^[/\\]+/, ''));
  if (!resolvedTarget.startsWith(resolvedBase + path.sep) && resolvedTarget !== resolvedBase) {
    return null;
  }
  return resolvedTarget;
}

/**
 * 解析控制器 Action 的形参名，用于参数绑定
 * 例如: async detail(id, page = 1) => ['id', 'page']
 */
export function extractParamNames(fn) {
  if (typeof fn !== 'function') return [];
  const src = fn.toString().replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  const m = src.match(/^[^(]*\(([^)]*)\)/);
  if (!m || !m[1].trim()) return [];
  return m[1]
    .split(',')
    .map((p) => p.split('=')[0].replace(/^\.\.\./, '').trim())
    .filter((p) => p && /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(p));
}

export class HttpError extends Error {
  constructor(status = 500, message = 'Internal Server Error', details = null) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.details = details;
  }
}

export class ValidateError extends HttpError {
  constructor(errors) {
    const msg = typeof errors === 'string' ? errors : Object.values(errors)[0] || '参数验证失败';
    super(422, msg, errors);
    this.name = 'ValidateError';
    this.errors = errors;
  }
}

export function abort(status = 500, message = '服务器错误') {
  throw new HttpError(status, message);
}

export function dump(...values) {
  const formatted = values.map((v) => {
    try {
      return typeof v === 'string' ? v : JSON.stringify(v, null, 2);
    } catch {
      return String(v);
    }
  }).join('\n');
  console.log('[TPNode dump]', formatted);
  return formatted;
}
