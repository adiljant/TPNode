import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

class MemoryStore {
  constructor() {
    this.map = new Map();
  }
  async get(key, defaultValue = null) {
    const item = this.map.get(key);
    if (!item) return defaultValue;
    if (item.expireAt && Date.now() > item.expireAt) {
      this.map.delete(key);
      return defaultValue;
    }
    return item.value;
  }
  async set(key, value, ttl = 0) {
    const expireAt = ttl > 0 ? Date.now() + ttl * 1000 : 0;
    this.map.set(key, { value, expireAt });
    return true;
  }
  async has(key) {
    const val = await this.get(key, Symbol.for('tpnode.miss'));
    return val !== Symbol.for('tpnode.miss');
  }
  async delete(key) {
    return this.map.delete(key);
  }
  async clear() {
    this.map.clear();
    return true;
  }
}

class FileStore {
  constructor(dir) {
    this.dir = dir;
    fs.mkdirSync(this.dir, { recursive: true });
  }
  _file(key) {
    const hash = crypto.createHash('md5').update(String(key)).digest('hex');
    return path.join(this.dir, `${hash}.json`);
  }
  async get(key, defaultValue = null) {
    const file = this._file(key);
    if (!fs.existsSync(file)) return defaultValue;
    try {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (data.expireAt && Date.now() > data.expireAt) {
        fs.unlinkSync(file);
        return defaultValue;
      }
      return data.value;
    } catch {
      return defaultValue;
    }
  }
  async set(key, value, ttl = 0) {
    fs.mkdirSync(this.dir, { recursive: true });
    const expireAt = ttl > 0 ? Date.now() + ttl * 1000 : 0;
    fs.writeFileSync(this._file(key), JSON.stringify({ key, value, expireAt }), 'utf8');
    return true;
  }
  async has(key) {
    const val = await this.get(key, Symbol.for('tpnode.miss'));
    return val !== Symbol.for('tpnode.miss');
  }
  async delete(key) {
    const file = this._file(key);
    if (fs.existsSync(file)) fs.unlinkSync(file);
    return true;
  }
  async clear() {
    if (!fs.existsSync(this.dir)) return true;
    for (const name of fs.readdirSync(this.dir)) {
      if (name.endsWith('.json')) fs.unlinkSync(path.join(this.dir, name));
    }
    return true;
  }
}

class RedisStore {
  constructor(config = {}) {
    this.config = config;
    this.client = null;
  }
  async _getClient() {
    if (this.client) return this.client;
    const { default: Redis } = await import('ioredis');
    this.client = new Redis(this.config);
    return this.client;
  }
  async get(key, defaultValue = null) {
    const c = await this._getClient();
    const raw = await c.get(key);
    if (raw === null) return defaultValue;
    try { return JSON.parse(raw); } catch { return raw; }
  }
  async set(key, value, ttl = 0) {
    const c = await this._getClient();
    const payload = JSON.stringify(value);
    if (ttl > 0) await c.set(key, payload, 'EX', ttl);
    else await c.set(key, payload);
    return true;
  }
  async has(key) {
    const c = await this._getClient();
    return (await c.exists(key)) === 1;
  }
  async delete(key) {
    const c = await this._getClient();
    await c.del(key);
    return true;
  }
  async clear() {
    const c = await this._getClient();
    await c.flushdb();
    return true;
  }
}

export class CacheManager {
  constructor(config = {}) {
    this.config = { default: 'memory', stores: { memory: { type: 'memory' } }, ...config };
    this.instances = new Map();
    this.prefix = this.config.prefix || 'tpnode:';
  }

  store(name) {
    const storeName = name || this.config.default || 'memory';
    if (this.instances.has(storeName)) return this.instances.get(storeName);
    const cfg = this.config.stores?.[storeName] || { type: storeName };
    let inst;
    if (cfg.type === 'file') {
      inst = new FileStore(cfg.path || path.resolve('runtime/cache'));
    } else if (cfg.type === 'redis') {
      inst = new RedisStore(cfg);
    } else {
      inst = new MemoryStore();
    }
    this.instances.set(storeName, inst);
    return inst;
  }

  _key(k) {
    return `${this.prefix}${k}`;
  }

  get(key, defaultValue = null) { return this.store().get(this._key(key), defaultValue); }
  set(key, value, ttl = 0) { return this.store().set(this._key(key), value, ttl); }
  has(key) { return this.store().has(this._key(key)); }
  delete(key) { return this.store().delete(this._key(key)); }
  clear() { return this.store().clear(); }

  async pull(key, defaultValue = null) {
    const val = await this.get(key, defaultValue);
    await this.delete(key);
    return val;
  }

  async inc(key, step = 1) {
    const cur = Number(await this.get(key, 0)) || 0;
    const next = cur + Number(step);
    await this.set(key, next);
    return next;
  }

  async dec(key, step = 1) {
    return this.inc(key, -Number(step));
  }

  async remember(key, fn, ttl = 0) {
    const cached = await this.get(key, Symbol.for('tpnode.miss'));
    if (cached !== Symbol.for('tpnode.miss')) return cached;
    const value = typeof fn === 'function' ? await fn() : fn;
    await this.set(key, value, ttl);
    return value;
  }
}
