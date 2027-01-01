import fs from 'node:fs';
import path from 'node:path';

function parseScalar(raw) {
  let val = String(raw).trim();
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1);
  }
  if (val === '') return '';
  if (val.toLowerCase() === 'true') return true;
  if (val.toLowerCase() === 'false') return false;
  if (val.toLowerCase() === 'null') return null;
  if (/^-?\d+(\.\d+)?$/.test(val)) return Number(val);
  return val;
}

/**
 * 零依赖 .env 加载器（同时支持 ThinkPHP [SECTION] INI 语法与标准 KEY=VALUE）
 */
export class EnvManager {
  constructor() {
    this._data = {};
  }

  load(filePath = path.resolve('.env')) {
    if (!fs.existsSync(filePath)) return this;
    const text = fs.readFileSync(filePath, 'utf8');
    let section = '';

    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#') || line.startsWith(';')) continue;

      const secMatch = line.match(/^\[([a-zA-Z0-9_.-]+)\]$/);
      if (secMatch) {
        section = secMatch[1].toUpperCase();
        continue;
      }

      const eqIdx = line.indexOf('=');
      if (eqIdx === -1) continue;
      const key = line.slice(0, eqIdx).trim().toUpperCase();
      const val = parseScalar(line.slice(eqIdx + 1));
      const fullKey = section ? `${section}_${key}` : key;
      this._data[fullKey] = val;
      if (process.env[fullKey] === undefined) {
        process.env[fullKey] = String(val ?? '');
      }
    }
    return this;
  }

  get(name, defaultValue = undefined) {
    if (!name) return { ...this._data };
    const normalized = String(name).trim().toUpperCase().replace(/\./g, '_');
    if (this._data[normalized] !== undefined) return this._data[normalized];
    if (process.env[normalized] !== undefined) return parseScalar(process.env[normalized]);
    return defaultValue;
  }

  has(name) {
    const val = this.get(name, Symbol.for('tpnode.miss'));
    return val !== Symbol.for('tpnode.miss');
  }

  set(name, value) {
    const normalized = String(name).trim().toUpperCase().replace(/\./g, '_');
    this._data[normalized] = value;
    process.env[normalized] = String(value ?? '');
    return this;
  }
}
