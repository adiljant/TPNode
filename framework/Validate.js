import crypto from 'node:crypto';
import { ValidateError } from './helpers.js';
import { Captcha } from './Captcha.js';

const _customRules = new Map();

export class Validate {
  constructor() {
    this.rule = {};
    this.message = {};
    this.scene = {};
    this.groups = {};
    this._errors = {};
    this._batch = false;
    this._failException = false;
    this._only = null;
    this._remove = new Map();
    this._append = new Map();
    this._cache = null;
  }

  setCache(cache) {
    this._cache = cache;
    return this;
  }

  /**
   * 校验验证码（一次性消费，委托 Captcha.check）
   */
  static async verifyCaptcha(cache, id, input) {
    return Captcha.check(cache, id, input);
  }

  /**
   * 快捷工厂：Validate.make({ name: 'require|min:2' }, { 'name.require': '必填' })
   */
  static make(rules = {}, messages = {}) {
    const v = new this();
    v.rule = { ...rules };
    v.message = { ...messages };
    return v;
  }

  /**
   * 全局注册自定义规则
   */
  static extend(name, fn) {
    if (typeof fn === 'function') _customRules.set(name, fn);
  }

  /**
   * 生成表单令牌（防 CSRF 重复提交）
   */
  static async createToken(cache, name = '__token__', ttl = 3600) {
    const token = crypto.randomBytes(24).toString('hex');
    if (cache) {
      await cache.set(`form_token:${name}:${token}`, 1, ttl);
    }
    return token;
  }

  /**
   * 校验并一次性消费表单令牌
   */
  static async verifyToken(cache, value, name = '__token__') {
    if (!value || !cache) return false;
    const key = `form_token:${name}:${value}`;
    const exists = await cache.has(key);
    if (!exists) return false;
    await cache.delete(key);
    return true;
  }

  batch(flag = true) {
    this._batch = flag;
    return this;
  }

  failException(flag = true) {
    this._failException = flag;
    return this;
  }

  only(fields = []) {
    this._only = Array.isArray(fields) ? fields : [fields];
    return this;
  }

  remove(field, rules) {
    const list = Array.isArray(rules) ? rules : String(rules).split('|').filter(Boolean);
    this._remove.set(field, new Set(list));
    return this;
  }

  append(field, rules) {
    const list = Array.isArray(rules) ? rules : String(rules).split('|').filter(Boolean);
    const prev = this._append.get(field) || [];
    this._append.set(field, [...prev, ...list]);
    return this;
  }

  getError() {
    if (this._batch) return { ...this._errors };
    const firstKey = Object.keys(this._errors)[0];
    return firstKey ? this._errors[firstKey] : '';
  }

  getErrors() {
    return { ...this._errors };
  }

  _msg(field, ruleName, defaultMsg) {
    return this.message[`${field}.${ruleName}`] || this.message[field] || defaultMsg;
  }

  _resolveFields(sceneOrGroup) {
    if (this._only) return this._only;
    if (sceneOrGroup) {
      if (Array.isArray(this.scene[sceneOrGroup])) return this.scene[sceneOrGroup];
      if (Array.isArray(this.groups[sceneOrGroup])) return this.groups[sceneOrGroup];
    }
    return Object.keys(this.rule);
  }

  check(data = {}, sceneName = null) {
    this._errors = {};
    const fields = this._resolveFields(sceneName);

    for (const field of fields) {
      const ruleDef = this.rule[field];
      if (!ruleDef) continue;
      let rules = Array.isArray(ruleDef) ? [...ruleDef] : String(ruleDef).split('|').filter(Boolean);

      const rem = this._remove.get(field);
      if (rem) rules = rules.filter((r) => !rem.has(r.split(':')[0].trim()));
      const app = this._append.get(field);
      if (app) rules.push(...app);

      const val = data[field];
      const isEmpty = val === undefined || val === null || val === '';

      for (const item of rules) {
        const colonIdx = item.indexOf(':');
        const ruleName = colonIdx >= 0 ? item.slice(0, colonIdx).trim() : item.trim();
        const ruleArg = colonIdx >= 0 ? item.slice(colonIdx + 1).trim() : '';

        if (!['require', 'requireIf', 'requireWith'].includes(ruleName) && isEmpty) continue;

        let ok = true;
        let defaultMsg = `${field} 验证未通过`;

        if (
          typeof this[ruleName] === 'function' &&
          !['check', 'checkGroup', 'batch', 'failException', 'only', 'remove', 'append', 'getError', 'getErrors'].includes(ruleName)
        ) {
          const res = this[ruleName](val, ruleArg, data);
          if (res !== true) {
            ok = false;
            defaultMsg = typeof res === 'string' ? res : defaultMsg;
          }
        } else if (_customRules.has(ruleName)) {
          const res = _customRules.get(ruleName)(val, ruleArg, data);
          if (res !== true) {
            ok = false;
            defaultMsg = typeof res === 'string' ? res : defaultMsg;
          }
        } else {
          switch (ruleName) {
            case 'require':
              ok = !isEmpty;
              defaultMsg = `${field} 不能为空`;
              break;
            case 'requireIf': {
              const [otherField, expected] = ruleArg.split(',');
              if (String(data[otherField]) === String(expected)) {
                ok = !isEmpty;
                defaultMsg = `${field} 在 ${otherField}=${expected} 时不能为空`;
              }
              break;
            }
            case 'requireWith':
              if (data[ruleArg] !== undefined && data[ruleArg] !== null && data[ruleArg] !== '') {
                ok = !isEmpty;
                defaultMsg = `${field} 在传入 ${ruleArg} 时不能为空`;
              }
              break;
            case 'email':
              ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val));
              defaultMsg = `${field} 不是有效的邮箱格式`;
              break;
            case 'mobile':
              ok = /^1[3-9]\d{9}$/.test(String(val));
              defaultMsg = `${field} 不是有效的手机号`;
              break;
            case 'url':
              try { new URL(String(val)); ok = true; } catch { ok = false; }
              defaultMsg = `${field} 不是有效的 URL`;
              break;
            case 'ip':
              ok = /^(\d{1,3}\.){3}\d{1,3}$/.test(String(val));
              defaultMsg = `${field} 不是有效的 IP 地址`;
              break;
            case 'number':
              ok = !Number.isNaN(Number(val)) && String(val).trim() !== '';
              defaultMsg = `${field} 必须是数字`;
              break;
            case 'integer':
              ok = Number.isInteger(Number(val)) && /^-?\d+$/.test(String(val));
              defaultMsg = `${field} 必须是整数`;
              break;
            case 'float':
              ok = /^-?\d+(\.\d+)?$/.test(String(val));
              defaultMsg = `${field} 必须是浮点数`;
              break;
            case 'boolean':
            case 'bool':
              ok = ['true', 'false', '0', '1', true, false, 0, 1].includes(val);
              defaultMsg = `${field} 必须是布尔值`;
              break;
            case 'alpha':
              ok = /^[A-Za-z]+$/.test(String(val));
              defaultMsg = `${field} 只能包含字母`;
              break;
            case 'alphaNum':
              ok = /^[A-Za-z0-9]+$/.test(String(val));
              defaultMsg = `${field} 只能包含字母和数字`;
              break;
            case 'alphaDash':
              ok = /^[A-Za-z0-9_-]+$/.test(String(val));
              defaultMsg = `${field} 只能包含字母、数字、下划线及破折号`;
              break;
            case 'chs':
              ok = /^[\u4e00-\u9fa5]+$/.test(String(val));
              defaultMsg = `${field} 只能包含汉字`;
              break;
            case 'chsAlpha':
              ok = /^[\u4e00-\u9fa5A-Za-z]+$/.test(String(val));
              defaultMsg = `${field} 只能包含汉字和字母`;
              break;
            case 'chsAlphaNum':
              ok = /^[\u4e00-\u9fa5A-Za-z0-9]+$/.test(String(val));
              defaultMsg = `${field} 只能包含汉字、字母和数字`;
              break;
            case 'min': {
              const n = Number(ruleArg);
              ok = typeof val === 'number' ? val >= n : String(val).length >= n;
              defaultMsg = `${field} 最小长度/值为 ${n}`;
              break;
            }
            case 'max': {
              const n = Number(ruleArg);
              ok = typeof val === 'number' ? val <= n : String(val).length <= n;
              defaultMsg = `${field} 最大长度/值为 ${n}`;
              break;
            }
            case 'length': {
              const parts = ruleArg.split(',').map(Number);
              const len = String(val).length;
              ok = parts.length === 2 ? (len >= parts[0] && len <= parts[1]) : len === parts[0];
              defaultMsg = parts.length === 2 ? `${field} 长度必须在 ${parts[0]}-${parts[1]} 之间` : `${field} 长度必须为 ${parts[0]}`;
              break;
            }
            case 'between': {
              const [lo, hi] = ruleArg.split(',').map(Number);
              const num = Number(val);
              ok = !Number.isNaN(num) && num >= lo && num <= hi;
              defaultMsg = `${field} 必须在 ${lo} 到 ${hi} 之间`;
              break;
            }
            case 'notBetween': {
              const [lo, hi] = ruleArg.split(',').map(Number);
              const num = Number(val);
              ok = !Number.isNaN(num) && (num < lo || num > hi);
              defaultMsg = `${field} 不能在 ${lo} 到 ${hi} 之间`;
              break;
            }
            case 'in': {
              const list = ruleArg.split(',').map((s) => s.trim());
              ok = list.includes(String(val));
              defaultMsg = `${field} 必须是 [${list.join(', ')}] 之一`;
              break;
            }
            case 'notIn': {
              const list = ruleArg.split(',').map((s) => s.trim());
              ok = !list.includes(String(val));
              defaultMsg = `${field} 不能是 [${list.join(', ')}] 之一`;
              break;
            }
            case 'confirm': {
              const target = ruleArg || `${field}_confirm`;
              ok = val === data[target];
              defaultMsg = `${field} 与 ${target} 不一致`;
              break;
            }
            case 'different': {
              ok = val !== data[ruleArg];
              defaultMsg = `${field} 不能与 ${ruleArg} 相同`;
              break;
            }
            case 'gt':
              ok = Number(val) > Number(ruleArg);
              defaultMsg = `${field} 必须大于 ${ruleArg}`;
              break;
            case 'egt':
              ok = Number(val) >= Number(ruleArg);
              defaultMsg = `${field} 必须大于等于 ${ruleArg}`;
              break;
            case 'lt':
              ok = Number(val) < Number(ruleArg);
              defaultMsg = `${field} 必须小于 ${ruleArg}`;
              break;
            case 'elt':
              ok = Number(val) <= Number(ruleArg);
              defaultMsg = `${field} 必须小于等于 ${ruleArg}`;
              break;
            case 'eq':
              ok = String(val) === String(ruleArg);
              defaultMsg = `${field} 必须等于 ${ruleArg}`;
              break;
            case 'date':
              ok = !Number.isNaN(Date.parse(String(val)));
              defaultMsg = `${field} 不是有效的日期格式`;
              break;
            case 'json':
              try { JSON.parse(String(val)); ok = true; } catch { ok = false; }
              defaultMsg = `${field} 不是有效的 JSON 字符串`;
              break;
            case 'regex':
              ok = new RegExp(ruleArg).test(String(val));
              defaultMsg = `${field} 格式不正确`;
              break;
            case 'captcha':
              // 验证码需通过 checkAsync() 异步校验
              ok = true;
              break;
            default:
              ok = true;
          }
        }

        if (!ok) {
          this._errors[field] = this._msg(field, ruleName, defaultMsg);
          if (!this._batch) {
            if (this._failException) throw new ValidateError(this.getError());
            return false;
          }
          break;
        }
      }
    }

    const passed = Object.keys(this._errors).length === 0;
    if (!passed && this._failException) {
      throw new ValidateError(this.getError());
    }
    return passed;
  }


  /**
   * 异步校验：执行全部同步规则后，再校验 `captcha`（或 `captcha:id字段名`）
   * 示例规则：{ code: 'require|captcha' } 或 { code: 'require|captcha:cid' }
   */
  async checkAsync(data = {}, sceneName = null) {
    const syncPassed = this.check(data, sceneName);
    if (!syncPassed && !this._batch) return false;

    const fields = this._resolveFields(sceneName);
    for (const field of fields) {
      if (this._errors[field]) continue;
      const ruleDef = this.rule[field];
      if (!ruleDef) continue;
      let rules = Array.isArray(ruleDef) ? [...ruleDef] : String(ruleDef).split('|').filter(Boolean);
      const rem = this._remove.get(field);
      if (rem) rules = rules.filter((r) => !rem.has(r.split(':')[0].trim()));
      const app = this._append.get(field);
      if (app) rules.push(...app);

      const capRule = rules.find((r) => r.split(':')[0].trim() === 'captcha');
      if (!capRule) continue;

      const colonIdx = capRule.indexOf(':');
      const idField = colonIdx >= 0 ? capRule.slice(colonIdx + 1).trim() : 'captcha_id';
      const val = data[field];
      const capId = data[idField];
      const ok = await Captcha.check(this._cache, capId, val);
      if (!ok) {
        this._errors[field] = this._msg(field, 'captcha', '验证码错误或已过期');
        if (!this._batch) {
          if (this._failException) throw new ValidateError(this.getError());
          return false;
        }
      }
    }

    const passed = Object.keys(this._errors).length === 0;
    if (!passed && this._failException) {
      throw new ValidateError(this.getError());
    }
    return passed;
  }

  checkGroup(data = {}, groupName) {
    return this.check(data, groupName);
  }
}
