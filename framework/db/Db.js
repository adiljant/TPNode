import { SqliteAdapter } from './adapters/sqlite.js';
import { MysqlAdapter } from './adapters/mysql.js';
import { PostgresAdapter } from './adapters/postgres.js';
import { QueryBuilder } from './QueryBuilder.js';

export class DbManager {
  constructor(config = {}, cache = null) {
    this.config = { default: 'sqlite', connections: {}, ...config };
    this.cache = cache;
    this.adapters = new Map();
    this._listeners = [];
    this._events = new Map();
    this._lastSql = '';
    this._rrIndex = 0;
  }

  setCache(cache) {
    this.cache = cache;
    return this;
  }

  getLastSql() {
    return this._lastSql;
  }

  /** SQL 监听（类似 ThinkPHP Db::listen） */
  listen(fn) {
    if (typeof fn === 'function') this._listeners.push(fn);
    return this;
  }

  /** 查询事件注册（before_select / before_find / after_insert / after_update / after_delete） */
  event(name, fn) {
    if (typeof fn !== 'function') return this;
    if (!this._events.has(name)) this._events.set(name, []);
    this._events.get(name).push(fn);
    return this;
  }

  async emit(name, payload) {
    const list = this._events.get(name);
    if (!list) return;
    for (const fn of list) {
      await fn(payload);
    }
  }

  getConnectionConfig(name) {
    const connName = name || this.config.default || 'sqlite';
    const cfg = this.config.connections?.[connName];
    if (!cfg) throw new Error(`未找到数据库配置: ${connName}`);
    return { name: connName, cfg };
  }

  /**
   * 获取适配器；若开启 deploy: 1 且 rw_separate: true，则读写自动分离
   */
  getAdapter(name, isRead = false) {
    const { name: connName, cfg } = this.getConnectionConfig(name);
    let targetName = connName;
    let targetCfg = cfg;

    if (cfg.deploy === 1 && cfg.rw_separate && isRead && Array.isArray(cfg.read) && cfg.read.length > 0) {
      const idx = this._rrIndex++ % cfg.read.length;
      targetName = `${connName}:read:${idx}`;
      targetCfg = { ...cfg, ...cfg.read[idx] };
    } else if (cfg.deploy === 1 && Array.isArray(cfg.write) && cfg.write.length > 0) {
      targetName = `${connName}:write:0`;
      targetCfg = { ...cfg, ...cfg.write[0] };
    }

    if (this.adapters.has(targetName)) return this.adapters.get(targetName);
    let adapter;
    switch (targetCfg.type) {
      case 'mysql':
        adapter = new MysqlAdapter(targetCfg);
        break;
      case 'postgres':
      case 'pg':
        adapter = new PostgresAdapter(targetCfg);
        break;
      case 'sqlite':
      default:
        adapter = new SqliteAdapter(targetCfg);
        break;
    }
    this.adapters.set(targetName, adapter);
    return adapter;
  }

  connect(name) {
    const db = this;
    return {
      table: (t) => new QueryBuilder(db, name, t),
      name: (n) => {
        const { cfg } = db.getConnectionConfig(name);
        return new QueryBuilder(db, name, `${cfg.prefix || ''}${n}`);
      },
      query: (sql, params = []) => db.query(sql, params, name),
      execute: (sql, params = []) => db.execute(sql, params, name),
      transaction: (fn) => db.transaction(fn, name),
      startTrans: () => db.startTrans(name),
      commit: () => db.commit(name),
      rollback: () => db.rollback(name)
    };
  }

  table(tableName) {
    return new QueryBuilder(this, this.config.default, tableName);
  }

  name(name) {
    const { cfg } = this.getConnectionConfig(this.config.default);
    return new QueryBuilder(this, this.config.default, `${cfg.prefix || ''}${name}`);
  }

  async _notifyListeners(sql, params, durationMs) {
    this._lastSql = sql;
    for (const fn of this._listeners) {
      try { fn(sql, params, durationMs); } catch {}
    }
  }

  async query(sql, params = [], connName) {
    const start = Date.now();
    const res = await this.getAdapter(connName, true).query(sql, params);
    await this._notifyListeners(sql, params, Date.now() - start);
    return res;
  }

  async execute(sql, params = [], connName) {
    const start = Date.now();
    const res = await this.getAdapter(connName, false).execute(sql, params);
    await this._notifyListeners(sql, params, Date.now() - start);
    return res;
  }

  async startTrans(connName) {
    return this.getAdapter(connName, false).execute('BEGIN');
  }

  async commit(connName) {
    return this.getAdapter(connName, false).execute('COMMIT');
  }

  async rollback(connName) {
    return this.getAdapter(connName, false).execute('ROLLBACK');
  }

  async transaction(fn, connName) {
    await this.startTrans(connName);
    try {
      const result = await fn(this.connect(connName));
      await this.commit(connName);
      return result;
    } catch (err) {
      await this.rollback(connName);
      throw err;
    }
  }

  async closeAll() {
    for (const adapter of this.adapters.values()) {
      await adapter.close();
    }
    this.adapters.clear();
  }
}
