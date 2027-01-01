import { HttpError } from '../helpers.js';

function pad(n) {
  return String(n).padStart(2, '0');
}
function fmtDateTime(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function resolveTimeRange(expr) {
  const now = new Date();
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0);
  const endOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);
  switch (String(expr).toLowerCase()) {
    case 'today':
    case 'd':
      return [fmtDateTime(startOfDay(now)), fmtDateTime(endOfDay(now))];
    case 'yesterday': {
      const y = new Date(now.getTime() - 86400000);
      return [fmtDateTime(startOfDay(y)), fmtDateTime(endOfDay(y))];
    }
    case 'week':
    case 'w': {
      const day = now.getDay() || 7;
      const mon = new Date(now.getTime() - (day - 1) * 86400000);
      const sun = new Date(mon.getTime() + 6 * 86400000);
      return [fmtDateTime(startOfDay(mon)), fmtDateTime(endOfDay(sun))];
    }
    case 'month':
    case 'm': {
      const first = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
      const last = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
      return [fmtDateTime(first), fmtDateTime(last)];
    }
    case 'year':
    case 'y': {
      const first = new Date(now.getFullYear(), 0, 1, 0, 0, 0);
      const last = new Date(now.getFullYear(), 11, 31, 23, 59, 59);
      return [fmtDateTime(first), fmtDateTime(last)];
    }
    default:
      return null;
  }
}

export class QueryBuilder {
  constructor(db, connectionName, tableName) {
    this.db = db;
    this.connectionName = connectionName;
    this.tableName = tableName;
    this._alias = '';
    this._fields = '*';
    this._wheres = [];
    this._orders = [];
    this._limit = null;
    this._offset = null;
    this._group = '';
    this._having = '';
    this._joins = [];
    this._unions = [];
    this._distinct = false;
    this._lock = false;
    this._comment = '';
    this._force = '';
    this._extra = '';
    this._duplicate = '';
    this._replace = false;
    this._strict = true;
    this._sequence = null;
    this._partition = '';
    this._fetchSql = false;
    this._failException = false;
    this._cache = null; // { key, ttl, always }
    this._withAttrs = new Map();
  }

  _clone() {
    const q = new QueryBuilder(this.db, this.connectionName, this.tableName);
    q._alias = this._alias;
    q._fields = this._fields;
    q._wheres = [...this._wheres];
    q._orders = [...this._orders];
    q._limit = this._limit;
    q._offset = this._offset;
    q._group = this._group;
    q._having = this._having;
    q._joins = [...this._joins];
    q._unions = [...this._unions];
    q._distinct = this._distinct;
    q._lock = this._lock;
    q._comment = this._comment;
    q._force = this._force;
    q._extra = this._extra;
    q._duplicate = this._duplicate;
    q._replace = this._replace;
    q._strict = this._strict;
    q._sequence = this._sequence;
    q._partition = this._partition;
    q._fetchSql = this._fetchSql;
    q._failException = this._failException;
    q._cache = this._cache ? { ...this._cache } : null;
    q._withAttrs = new Map(this._withAttrs);
    return q;
  }

  getOptions() {
    return {
      table: this.tableName,
      alias: this._alias,
      field: this._fields,
      where: this._wheres,
      order: this._orders,
      limit: this._limit,
      offset: this._offset,
      group: this._group,
      having: this._having,
      join: this._joins,
      distinct: this._distinct,
      lock: this._lock,
      cache: this._cache,
      comment: this._comment,
      force: this._force,
      strict: this._strict,
      failException: this._failException
    };
  }

  // ===== 链式操作 =====
  table(name) {
    this.tableName = name;
    return this;
  }

  alias(name) {
    this._alias = name;
    return this;
  }

  field(fields) {
    this._fields = Array.isArray(fields) ? fields.join(', ') : String(fields);
    return this;
  }

  distinct(flag = true) {
    this._distinct = Boolean(flag);
    return this;
  }

  lock(flag = true) {
    this._lock = flag;
    return this;
  }

  comment(text) {
    this._comment = String(text);
    return this;
  }

  force(indexName) {
    this._force = String(indexName);
    return this;
  }

  extra(sql) {
    this._extra = String(sql);
    return this;
  }

  duplicate(sql) {
    this._duplicate = String(sql);
    return this;
  }

  replace(flag = true) {
    this._replace = Boolean(flag);
    return this;
  }

  strict(flag = true) {
    this._strict = Boolean(flag);
    return this;
  }

  sequence(name) {
    this._sequence = name;
    return this;
  }

  partition(name) {
    this._partition = String(name);
    return this;
  }

  fetchSql(flag = true) {
    this._fetchSql = Boolean(flag);
    return this;
  }

  failException(flag = true) {
    this._failException = Boolean(flag);
    return this;
  }

  cache(keyOrTtl = true, ttl = 60) {
    if (keyOrTtl === false) {
      this._cache = null;
    } else if (typeof keyOrTtl === 'number') {
      this._cache = { key: null, ttl: keyOrTtl, always: false };
    } else if (typeof keyOrTtl === 'string') {
      this._cache = { key: keyOrTtl, ttl: Number(ttl) || 60, always: false };
    } else {
      this._cache = { key: null, ttl: Number(ttl) || 60, always: false };
    }
    return this;
  }

  cacheAlways(keyOrTtl = true, ttl = 60) {
    this.cache(keyOrTtl, ttl);
    if (this._cache) this._cache.always = true;
    return this;
  }

  withAttr(field, fn) {
    if (typeof field === 'object' && field !== null) {
      for (const [k, v] of Object.entries(field)) {
        if (typeof v === 'function') this._withAttrs.set(k, v);
      }
    } else if (typeof fn === 'function') {
      this._withAttrs.set(field, fn);
    }
    return this;
  }

  // ===== WHERE 与查询表达式 =====
  where(field, opOrVal, val) {
    if (typeof field === 'object' && field !== null) {
      for (const [k, v] of Object.entries(field)) {
        this.where(k, '=', v);
      }
      return this;
    }
    if (arguments.length === 2) {
      this._wheres.push({ bool: 'AND', field, op: '=', val: opOrVal });
    } else {
      this._wheres.push({ bool: 'AND', field, op: String(opOrVal).toUpperCase(), val });
    }
    return this;
  }

  whereOr(field, opOrVal, val) {
    if (arguments.length === 2) {
      this._wheres.push({ bool: 'OR', field, op: '=', val: opOrVal });
    } else {
      this._wheres.push({ bool: 'OR', field, op: String(opOrVal).toUpperCase(), val });
    }
    return this;
  }

  whereIn(field, values = []) {
    this._wheres.push({ bool: 'AND', field, op: 'IN', val: values });
    return this;
  }

  whereNotIn(field, values = []) {
    this._wheres.push({ bool: 'AND', field, op: 'NOT IN', val: values });
    return this;
  }

  whereBetween(field, range = []) {
    this._wheres.push({ bool: 'AND', field, op: 'BETWEEN', val: range });
    return this;
  }

  whereNotBetween(field, range = []) {
    this._wheres.push({ bool: 'AND', field, op: 'NOT BETWEEN', val: range });
    return this;
  }

  whereLike(field, pattern) {
    this._wheres.push({ bool: 'AND', field, op: 'LIKE', val: pattern });
    return this;
  }

  whereNull(field) {
    this._wheres.push({ bool: 'AND', field, op: 'IS NULL' });
    return this;
  }

  whereNotNull(field) {
    this._wheres.push({ bool: 'AND', field, op: 'IS NOT NULL' });
    return this;
  }

  whereColumn(col1, op, col2) {
    this._wheres.push({ bool: 'AND', field: col1, op: 'COLUMN', cmp: op, val: col2 });
    return this;
  }

  whereExp(expr) {
    this._wheres.push({ bool: 'AND', field: '', op: 'EXP', val: expr });
    return this;
  }

  whereTime(field, opOrRange, range = null) {
    const preset = resolveTimeRange(opOrRange);
    if (preset) {
      return this.whereBetween(field, preset);
    }
    const op = String(opOrRange).toUpperCase();
    if (op === 'BETWEEN' && Array.isArray(range)) {
      return this.whereBetween(field, range);
    }
    return this.where(field, op, range);
  }

  join(table, condition, type = 'INNER') {
    this._joins.push(`${type.toUpperCase()} JOIN ${table} ON ${condition}`);
    return this;
  }

  leftJoin(table, condition) {
    return this.join(table, condition, 'LEFT');
  }

  rightJoin(table, condition) {
    return this.join(table, condition, 'RIGHT');
  }

  union(sqlOrBuilder, all = false) {
    const sql = typeof sqlOrBuilder === 'string'
      ? sqlOrBuilder
      : sqlOrBuilder.buildSelectSql().sql;
    this._unions.push({ sql, all });
    return this;
  }

  unionAll(sqlOrBuilder) {
    return this.union(sqlOrBuilder, true);
  }

  order(expr, dir) {
    if (dir) {
      this._orders.push(`${expr} ${String(dir).toUpperCase()}`);
    } else {
      this._orders.push(expr);
    }
    return this;
  }

  group(expr) {
    this._group = expr;
    return this;
  }

  having(expr) {
    this._having = expr;
    return this;
  }

  limit(n, offset = null) {
    this._limit = Number(n);
    if (offset !== null) this._offset = Number(offset);
    return this;
  }

  page(pageNum = 1, pageSize = 15) {
    const p = Math.max(1, Number(pageNum) || 1);
    const size = Math.max(1, Number(pageSize) || 15);
    this._limit = size;
    this._offset = (p - 1) * size;
    return this;
  }

  _buildWhere() {
    if (this._wheres.length === 0) return { sql: '', params: [] };
    const parts = [];
    const params = [];
    this._wheres.forEach((w, idx) => {
      const prefix = idx === 0 ? '' : `${w.bool} `;
      const col = w.field;
      if (w.op === 'IS NULL' || w.op === 'IS NOT NULL') {
        parts.push(`${prefix}${col} ${w.op}`);
      } else if (w.op === 'EXP') {
        parts.push(`${prefix}(${w.val})`);
      } else if (w.op === 'COLUMN') {
        parts.push(`${prefix}${col} ${w.cmp} ${w.val}`);
      } else if (w.op === 'IN' || w.op === 'NOT IN') {
        if (!Array.isArray(w.val) || w.val.length === 0) {
          parts.push(`${prefix}${w.op === 'IN' ? '1 = 0' : '1 = 1'}`);
        } else {
          const ph = w.val.map(() => '?').join(', ');
          parts.push(`${prefix}${col} ${w.op} (${ph})`);
          params.push(...w.val);
        }
      } else if (w.op === 'BETWEEN' || w.op === 'NOT BETWEEN') {
        parts.push(`${prefix}${col} ${w.op} ? AND ?`);
        params.push(w.val[0], w.val[1]);
      } else {
        parts.push(`${prefix}${col} ${w.op} ?`);
        params.push(w.val);
      }
    });
    return { sql: ` WHERE ${parts.join(' ')}`, params };
  }

  buildSelectSql() {
    const { sql: whereSql, params } = this._buildWhere();
    const distinctSql = this._distinct ? 'DISTINCT ' : '';
    const extraSql = this._extra ? `${this._extra} ` : '';
    const tableExpr = this._alias ? `${this.tableName} ${this._alias}` : this.tableName;
    const partSql = this._partition ? ` PARTITION (${this._partition})` : '';
    const forceSql = this._force ? ` FORCE INDEX (${this._force})` : '';

    let sql = `SELECT ${extraSql}${distinctSql}${this._fields} FROM ${tableExpr}${partSql}${forceSql}`;
    if (this._joins.length > 0) sql += ` ${this._joins.join(' ')}`;
    sql += whereSql;
    if (this._group) sql += ` GROUP BY ${this._group}`;
    if (this._having) sql += ` HAVING ${this._having}`;
    if (this._unions.length > 0) {
      for (const u of this._unions) {
        sql += ` UNION${u.all ? ' ALL' : ''} ${u.sql}`;
      }
    }
    if (this._orders.length > 0) sql += ` ORDER BY ${this._orders.join(', ')}`;
    if (this._limit !== null) {
      sql += ` LIMIT ${this._limit}`;
      if (this._offset !== null) sql += ` OFFSET ${this._offset}`;
    }
    if (this._lock) {
      sql += typeof this._lock === 'string' ? ` ${this._lock}` : ' FOR UPDATE';
    }
    if (this._comment) {
      sql += ` /* ${this._comment} */`;
    }
    return { sql, params };
  }

  /** 子查询构建 */
  buildSql(sub = true) {
    const { sql } = this.buildSelectSql();
    return sub ? `( ${sql} )` : sql;
  }

  _applyWithAttrs(rows) {
    if (this._withAttrs.size === 0) return rows;
    return rows.map((row) => {
      const copy = { ...row };
      for (const [k, fn] of this._withAttrs.entries()) {
        copy[k] = fn(copy[k], copy);
      }
      return copy;
    });
  }

  // ===== 执行查询 =====
  async select() {
    await this.db.emit('before_select', this);
    const { sql, params } = this.buildSelectSql();
    if (this._fetchSql) return { sql, params };

    const cacheStore = this.db.cache;
    if (this._cache && cacheStore) {
      const key = this._cache.key || `db:${sql}:${JSON.stringify(params)}`;
      const cached = await cacheStore.get(key, Symbol.for('tpnode.miss'));
      if (cached !== Symbol.for('tpnode.miss')) return cached;
      const rows = this._applyWithAttrs(await this.db.query(sql, params, this.connectionName));
      if (rows.length > 0 || this._cache.always) {
        await cacheStore.set(key, rows, this._cache.ttl);
      }
      return rows;
    }

    const rows = this._applyWithAttrs(await this.db.query(sql, params, this.connectionName));
    if (this._failException && rows.length === 0) {
      throw new HttpError(404, `查询数据为空: ${this.tableName}`);
    }
    return rows;
  }

  async find() {
    await this.db.emit('before_find', this);
    const clone = this._clone().limit(1);
    clone._failException = false;
    const res = await clone.select();
    if (this._fetchSql) return res;
    const row = res[0] || null;
    if (this._failException && !row) {
      throw new HttpError(404, `记录不存在: ${this.tableName}`);
    }
    return row;
  }

  async value(col, defaultValue = null) {
    const row = await this._clone().field(col).find();
    if (this._fetchSql) return row;
    return row && row[col] !== undefined ? row[col] : defaultValue;
  }

  async column(field, key = null) {
    const cols = key ? `${key}, ${field}` : field;
    const rows = await this._clone().field(cols).select();
    if (this._fetchSql) return rows;
    if (!key) return rows.map((r) => r[field]);
    const out = {};
    for (const r of rows) {
      out[r[key]] = r[field];
    }
    return out;
  }

  // ===== 聚合查询 =====
  async _aggregate(fn, col = '*') {
    const { sql: whereSql, params } = this._buildWhere();
    const sql = `SELECT ${fn}(${col}) AS agg_val FROM ${this.tableName}${whereSql}`;
    if (this._fetchSql) return { sql, params };
    const rows = await this.db.query(sql, params, this.connectionName);
    return Number(rows[0]?.agg_val ?? 0);
  }

  count(col = '*') { return this._aggregate('COUNT', col); }
  sum(col) { return this._aggregate('SUM', col); }
  avg(col) { return this._aggregate('AVG', col); }
  max(col) { return this._aggregate('MAX', col); }
  min(col) { return this._aggregate('MIN', col); }

  async paginate(listRows = 10, currentPage = 1) {
    const page = Math.max(1, Number(currentPage) || 1);
    const perPage = Math.max(1, Number(listRows) || 10);
    const total = await this._clone().count();
    const lastPage = Math.max(1, Math.ceil(total / perPage));
    const data = await this._clone().page(page, perPage).select();
    return {
      data,
      total,
      per_page: perPage,
      current_page: page,
      last_page: lastPage
    };
  }

  // ===== 写入 / 更新 / 删除 =====
  async insert(data = {}) {
    const keys = Object.keys(data);
    const vals = keys.map((k) => data[k]);
    const ph = keys.map(() => '?').join(', ');
    const verb = this._replace ? 'REPLACE' : 'INSERT';
    let sql = `${verb} INTO ${this.tableName} (${keys.join(', ')}) VALUES (${ph})`;
    if (this._duplicate) sql += ` ON DUPLICATE KEY UPDATE ${this._duplicate}`;
    if (this._fetchSql) return { sql, params: vals };
    const res = await this.db.execute(sql, vals, this.connectionName);
    await this.db.emit('after_insert', { table: this.tableName, data, result: res });
    return res;
  }

  async insertGetId(data = {}) {
    const res = await this.insert(data);
    if (this._fetchSql) return res;
    return res.insertId;
  }

  async insertAll(rows = []) {
    if (!Array.isArray(rows) || rows.length === 0) return { affectedRows: 0, insertId: 0 };
    const keys = Object.keys(rows[0]);
    const phRow = `(${keys.map(() => '?').join(', ')})`;
    const params = [];
    for (const r of rows) {
      for (const k of keys) params.push(r[k]);
    }
    const verb = this._replace ? 'REPLACE' : 'INSERT';
    const sql = `${verb} INTO ${this.tableName} (${keys.join(', ')}) VALUES ${rows.map(() => phRow).join(', ')}`;
    if (this._fetchSql) return { sql, params };
    return this.db.execute(sql, params, this.connectionName);
  }

  async update(data = {}) {
    const keys = Object.keys(data);
    const vals = keys.map((k) => data[k]);
    const sets = keys.map((k) => `${k} = ?`).join(', ');
    const { sql: whereSql, params } = this._buildWhere();
    const sql = `UPDATE ${this.tableName} SET ${sets}${whereSql}`;
    if (this._fetchSql) return { sql, params: [...vals, ...params] };
    const res = await this.db.execute(sql, [...vals, ...params], this.connectionName);
    await this.db.emit('after_update', { table: this.tableName, data, result: res });
    return res;
  }

  async inc(field, step = 1) {
    const { sql: whereSql, params } = this._buildWhere();
    const sql = `UPDATE ${this.tableName} SET ${field} = ${field} + ?${whereSql}`;
    if (this._fetchSql) return { sql, params: [Number(step), ...params] };
    return this.db.execute(sql, [Number(step), ...params], this.connectionName);
  }

  async dec(field, step = 1) {
    const { sql: whereSql, params } = this._buildWhere();
    const sql = `UPDATE ${this.tableName} SET ${field} = ${field} - ?${whereSql}`;
    if (this._fetchSql) return { sql, params: [Number(step), ...params] };
    return this.db.execute(sql, [Number(step), ...params], this.connectionName);
  }

  async delete() {
    const { sql: whereSql, params } = this._buildWhere();
    const sql = `DELETE FROM ${this.tableName}${whereSql}`;
    if (this._fetchSql) return { sql, params };
    const res = await this.db.execute(sql, params, this.connectionName);
    await this.db.emit('after_delete', { table: this.tableName, result: res });
    return res;
  }
}
