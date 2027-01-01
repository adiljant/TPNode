import crypto from 'node:crypto';

export class Session {
  constructor(req, res, cache, config = {}) {
    this.req = req;
    this.res = res;
    this.cache = cache;
    this.name = config.name || 'TPNODE_SESSID';
    this.expire = Number(config.expire || 1440 * 60); // 默认 24 小时（秒）
    this.prefix = config.prefix || 'sess:';
    this.id = req.cookie(this.name) || '';
    this._data = {};
    this._dirty = false;
    this._loaded = false;
  }

  _key() {
    return `${this.prefix}${this.id}`;
  }

  async start() {
    if (this._loaded) return this;
    if (this.id) {
      const saved = await this.cache.get(this._key(), null);
      if (saved && typeof saved === 'object') {
        this._data = saved;
      }
    } else {
      this.id = crypto.randomBytes(20).toString('hex');
      this.res.cookie(this.name, this.id, { httpOnly: true, path: '/', sameSite: 'Lax' });
    }
    this._loaded = true;
    return this;
  }

  /**
   * 重建 Session ID（登录时防会话固定攻击，对应 PHP session_regenerate_id(true)）
   */
  async regenerate() {
    await this.start();
    const oldKey = this._key();
    if (this.id && this.cache) {
      await this.cache.delete(oldKey);
    }
    this.id = crypto.randomBytes(20).toString('hex');
    if (this.res && !this.res.sent) {
      this.res.cookie(this.name, this.id, { httpOnly: true, path: '/', sameSite: 'Lax' });
    }
    this._dirty = true;
    await this.save();
    return this;
  }

  async get(name, defaultValue = null) {
    await this.start();
    if (name === undefined) return { ...this._data };
    return this._data[name] !== undefined ? this._data[name] : defaultValue;
  }

  async set(name, value) {
    await this.start();
    this._data[name] = value;
    this._dirty = true;
    await this.save();
    return this;
  }

  async has(name) {
    await this.start();
    return Object.prototype.hasOwnProperty.call(this._data, name) && this._data[name] !== undefined;
  }

  async delete(name) {
    await this.start();
    delete this._data[name];
    this._dirty = true;
    await this.save();
    return this;
  }

  async pull(name, defaultValue = null) {
    const val = await this.get(name, defaultValue);
    await this.delete(name);
    return val;
  }

  async clear() {
    await this.start();
    this._data = {};
    this._dirty = true;
    await this.save();
    return this;
  }

  async destroy() {
    if (this.id) {
      await this.cache.delete(this._key());
    }
    this.id = '';
    this._data = {};
    this._dirty = false;
    this._loaded = false;
    if (this.res && !this.res.sent) {
      this.res.clearCookie(this.name);
    }
    return this;
  }

  async save() {
    if (!this._dirty || !this.id) return;
    await this.cache.set(this._key(), this._data, this.expire);
    this._dirty = false;
  }
}
