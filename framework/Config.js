import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { deepMerge, isPlainObject } from './helpers.js';

/**
 * 配置管理类（对标 ThinkPHP 8.0 think\Config）
 * 支持点语法读取、检测、动态设置与运行时加载
 */
export class ConfigManager {
  constructor(initial = {}) {
    this._data = { ...initial };
  }

  /** 将所有顶层配置段同步挂载到对象本身，兼容 this.app.config.app.debug 老写法 */
  syncObject() {
    for (const [k, v] of Object.entries(this._data)) {
      this[k] = v;
    }
    return this;
  }

  get(name, defaultValue = undefined) {
    if (!name) return { ...this._data };
    const parts = String(name).split('.');
    let cur = this._data;
    for (const part of parts) {
      if (cur === null || cur === undefined || typeof cur !== 'object' || !(part in cur)) {
        return defaultValue;
      }
      cur = cur[part];
    }
    return cur;
  }

  has(name) {
    const val = this.get(name, Symbol.for('tpnode.miss'));
    return val !== Symbol.for('tpnode.miss');
  }

  set(nameOrObj, valueOrSection = undefined) {
    if (isPlainObject(nameOrObj)) {
      const section = valueOrSection;
      if (section) {
        this._data[section] = deepMerge(this._data[section] || {}, nameOrObj);
      } else {
        this._data = deepMerge(this._data, nameOrObj);
      }
      return this.syncObject();
    }

    const parts = String(nameOrObj).split('.');
    let cur = this._data;
    for (let i = 0; i < parts.length - 1; i++) {
      const p = parts[i];
      if (!isPlainObject(cur[p])) cur[p] = {};
      cur = cur[p];
    }
    cur[parts[parts.length - 1]] = valueOrSection;
    return this.syncObject();
  }

  async load(filePath, section) {
    if (!fs.existsSync(filePath)) return this;
    const mod = await import(pathToFileURL(filePath).href);
    const data = mod?.default;
    if (isPlainObject(data)) {
      if (section) {
        this._data[section] = deepMerge(this._data[section] || {}, data);
      } else {
        this._data = deepMerge(this._data, data);
      }
      this.syncObject();
    }
    return this;
  }

  all() {
    return { ...this._data };
  }
}
