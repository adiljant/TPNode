import { QueryBuilder } from './db/QueryBuilder.js';
import { snakeCase, ucfirst } from './helpers.js';

let _defaultDb = null;
export function bindModelDb(db) {
  _defaultDb = db;
}

/**
 * 模型数据集（继承自原生 Array，完全兼容数组方法）
 */
export class ModelCollection extends Array {
  isEmpty() { return this.length === 0; }
  toJSON() { return this.map((item) => (item?.toJSON ? item.toJSON() : item)); }
  toArray() { return this.toJSON(); }
  hidden(fields) { this.forEach((m) => m?.hidden?.(fields)); return this; }
  visible(fields) { this.forEach((m) => m?.visible?.(fields)); return this; }
  append(attrs) { this.forEach((m) => m?.append?.(attrs)); return this; }
}

function castValue(value, type, isRead = true) {
  if (value === null || value === undefined) return value;
  switch (String(type).toLowerCase()) {
    case 'int':
    case 'integer':
      return parseInt(value, 10) || 0;
    case 'float':
    case 'double':
      return parseFloat(value) || 0;
    case 'bool':
    case 'boolean':
      return isRead ? Boolean(Number(value) || value === 'true' || value === true) : (value ? 1 : 0);
    case 'string':
      return String(value);
    case 'json':
    case 'array':
      if (isRead) {
        if (typeof value === 'string') {
          try { return JSON.parse(value); } catch { return type === 'array' ? [] : {}; }
        }
        return value;
      }
      return typeof value === 'string' ? value : JSON.stringify(value);
    default:
      return value;
  }
}

class ModelQuery extends QueryBuilder {
  constructor(ModelClass) {
    const db = ModelClass.db || _defaultDb;
    const conn = ModelClass.connection || db.config.default;
    const { cfg } = db.getConnectionConfig(conn);
    const table = ModelClass.table || `${cfg.prefix || ''}${ModelClass.name_ || snakeCase(ModelClass.name)}`;
    super(db, conn, table);
    this.ModelClass = ModelClass;
    this._withRelations = [];
    this._withCounts = [];
    this._includeTrashed = false;
    this._onlyTrashed = false;
  }

  _clone() {
    const q = new ModelQuery(this.ModelClass);
    Object.assign(q, super._clone());
    q.ModelClass = this.ModelClass;
    q._withRelations = [...this._withRelations];
    q._withCounts = [...this._withCounts];
    q._includeTrashed = this._includeTrashed;
    q._onlyTrashed = this._onlyTrashed;
    return q;
  }

  with(relations) {
    const list = Array.isArray(relations) ? relations : [relations];
    this._withRelations.push(...list);
    return this;
  }

  withCount(relations) {
    const list = Array.isArray(relations) ? relations : [relations];
    this._withCounts.push(...list);
    return this;
  }

  withTrashed() {
    this._includeTrashed = true;
    this._onlyTrashed = false;
    return this;
  }

  onlyTrashed() {
    this._onlyTrashed = true;
    this._includeTrashed = false;
    return this;
  }

  /** 查询范围：User.scope('active') 或 User.scope([['age', 18]]) */
  scope(names, ...args) {
    const proto = this.ModelClass.prototype;
    const list = Array.isArray(names) ? names : [names];
    for (const item of list) {
      if (Array.isArray(item)) {
        const [scopeName, ...sArgs] = item;
        const fn = proto[`scope${ucfirst(scopeName)}`] || this.ModelClass[`scope${ucfirst(scopeName)}`];
        if (typeof fn === 'function') fn(this, ...sArgs);
      } else {
        const fn = proto[`scope${ucfirst(item)}`] || this.ModelClass[`scope${ucfirst(item)}`];
        if (typeof fn === 'function') fn(this, ...args);
      }
    }
    return this;
  }

  /** 搜索器：User.withSearch(['name', 'status'], params) */
  withSearch(fields = [], data = {}) {
    const proto = this.ModelClass.prototype;
    for (const f of fields) {
      const val = data[f];
      if (val === undefined || val === null || val === '') continue;
      const fnName = `search${f.split('_').map(ucfirst).join('')}Attr`;
      const fn = proto[fnName] || this.ModelClass[fnName];
      if (typeof fn === 'function') fn(this, val, data);
    }
    return this;
  }

  _applySoftDelete() {
    const dt = this.ModelClass.deleteTime;
    if (!dt) return;
    const hasFilter = this._wheres.some((w) => w.field === dt);
    if (hasFilter) return;
    if (this._onlyTrashed) {
      this.whereNotNull(dt);
    } else if (!this._includeTrashed) {
      this.whereNull(dt);
    }
  }

  async select() {
    this._applySoftDelete();
    const res = await super.select();
    if (this._fetchSql) return res;
    const models = new ModelCollection(...res.map((r) => this.ModelClass.hydrate(r)));
    if (this._withRelations.length > 0 && models.length > 0) {
      await this.ModelClass._eagerLoad(models, this._withRelations);
    }
    if (this._withCounts.length > 0 && models.length > 0) {
      await this.ModelClass._eagerCount(models, this._withCounts);
    }
    if (typeof this.ModelClass.onAfterRead === 'function') {
      for (const m of models) await this.ModelClass.onAfterRead(m);
    }
    return models;
  }

  async find() {
    this._applySoftDelete();
    const clone = this._clone().limit(1);
    const res = await clone.select();
    if (this._fetchSql) return res;
    return res[0] || null;
  }

  async paginate(listRows = 10, currentPage = 1) {
    this._applySoftDelete();
    const page = Math.max(1, Number(currentPage) || 1);
    const perPage = Math.max(1, Number(listRows) || 10);
    const total = await this._clone().count();
    const lastPage = Math.max(1, Math.ceil(total / perPage));
    const q = this._clone().page(page, perPage);
    q._withRelations = [...this._withRelations];
    q._withCounts = [...this._withCounts];
    q._includeTrashed = this._includeTrashed;
    q._onlyTrashed = this._onlyTrashed;
    const data = await q.select();
    return {
      data,
      total,
      per_page: perPage,
      current_page: page,
      last_page: lastPage
    };
  }
}

export class Model {
  static pk = 'id';
  static table = '';
  static connection = '';
  static autoWriteTimestamp = false;
  static createTime = 'create_time';
  static updateTime = 'update_time';
  static deleteTime = null;
  static hidden = [];
  static visible = [];
  static append = [];
  static readonly = [];
  static json = [];
  static type = {};
  static mapping = {};

  constructor(data = {}) {
    this._data = { ...data };
    this._relations = {};
    this._instanceHidden = new Set();
    this._instanceVisible = new Set();
    this._instanceAppend = new Set();

    const Cls = this.constructor;
    // 读取时应用 JSON 字段与类型转换
    for (const jf of (Cls.json || [])) {
      if (this._data[jf] !== undefined) {
        this._data[jf] = castValue(this._data[jf], 'json', true);
      }
    }
    for (const [k, t] of Object.entries(Cls.type || {})) {
      if (this._data[k] !== undefined) {
        this._data[k] = castValue(this._data[k], t, true);
      }
    }

    return new Proxy(this, {
      get(target, prop, receiver) {
        if (prop in target || typeof prop === 'symbol') {
          return Reflect.get(target, prop, receiver);
        }
        const mapped = Cls.mapping?.[prop] || prop;
        if (prop in target._relations) return target._relations[prop];
        const getter = `get${String(prop).split('_').map(ucfirst).join('')}Attr`;
        if (typeof target[getter] === 'function') {
          return target[getter](target._data[mapped], target._data);
        }
        if (mapped in target._data) return target._data[mapped];
        return undefined;
      },
      set(target, prop, value, receiver) {
        if (prop in target || typeof prop === 'symbol' || String(prop).startsWith('_')) {
          return Reflect.set(target, prop, value, receiver);
        }
        const mapped = Cls.mapping?.[prop] || prop;
        const setter = `set${String(prop).split('_').map(ucfirst).join('')}Attr`;
        target._data[mapped] = typeof target[setter] === 'function'
          ? target[setter](value, target._data)
          : value;
        return true;
      }
    });
  }

  hidden(fields = []) {
    for (const f of (Array.isArray(fields) ? fields : [fields])) this._instanceHidden.add(f);
    return this;
  }

  visible(fields = []) {
    for (const f of (Array.isArray(fields) ? fields : [fields])) this._instanceVisible.add(f);
    return this;
  }

  append(attrs = []) {
    for (const a of (Array.isArray(attrs) ? attrs : [attrs])) this._instanceAppend.add(a);
    return this;
  }

  static hydrate(row) {
    return new this(row);
  }

  static query() { return new ModelQuery(this); }
  static where(...args) { return this.query().where(...args); }
  static whereOr(...args) { return this.query().whereOr(...args); }
  static whereIn(...args) { return this.query().whereIn(...args); }
  static whereLike(...args) { return this.query().whereLike(...args); }
  static whereTime(...args) { return this.query().whereTime(...args); }
  static order(...args) { return this.query().order(...args); }
  static field(...args) { return this.query().field(...args); }
  static with(...args) { return this.query().with(...args); }
  static withCount(...args) { return this.query().withCount(...args); }
  static scope(...args) { return this.query().scope(...args); }
  static withSearch(...args) { return this.query().withSearch(...args); }
  static withTrashed() { return this.query().withTrashed(); }
  static onlyTrashed() { return this.query().onlyTrashed(); }
  static select() { return this.query().select(); }
  static paginate(...args) { return this.query().paginate(...args); }
  static count(col = '*') { return this.query().count(col); }

  static async find(id) {
    if (id !== undefined) return this.query().where(this.pk, id).find();
    return this.query().find();
  }

  static _prepareWriteData(data, isUpdate = false) {
    const out = { ...data };
    const readonlySet = new Set(this.readonly || []);
    if (isUpdate) {
      for (const rf of readonlySet) delete out[rf];
    }
    // 写入前应用 JSON 与类型转换
    for (const jf of (this.json || [])) {
      if (out[jf] !== undefined) out[jf] = castValue(out[jf], 'json', false);
    }
    for (const [k, t] of Object.entries(this.type || {})) {
      if (out[k] !== undefined) out[k] = castValue(out[k], t, false);
    }
    return out;
  }

  static async create(data = {}) {
    const instance = new this();
    for (const [k, v] of Object.entries(data)) {
      instance[k] = v;
    }
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    if (this.autoWriteTimestamp) {
      if (this.createTime && instance._data[this.createTime] === undefined) instance._data[this.createTime] = now;
      if (this.updateTime && instance._data[this.updateTime] === undefined) instance._data[this.updateTime] = now;
    }
    if (typeof this.onBeforeWrite === 'function') await this.onBeforeWrite(instance);
    if (typeof this.onBeforeInsert === 'function') await this.onBeforeInsert(instance);

    const payload = this._prepareWriteData(instance._data, false);
    const id = await this.query().insertGetId(payload);
    const created = await this.find(id);

    if (typeof this.onAfterInsert === 'function') await this.onAfterInsert(created);
    if (typeof this.onAfterWrite === 'function') await this.onAfterWrite(created);
    return created;
  }

  static async update(data = {}, where = {}) {
    const payload = this._prepareWriteData(data, true);
    if (this.autoWriteTimestamp && this.updateTime && payload[this.updateTime] === undefined) {
      payload[this.updateTime] = new Date().toISOString().slice(0, 19).replace('T', ' ');
    }
    const q = this.query();
    if (where && typeof where === 'object') q.where(where);
    return q.update(payload);
  }

  static async destroy(ids, force = false) {
    const list = Array.isArray(ids) ? ids : [ids];
    if (list.length === 0) return 0;
    const models = await this.withTrashed().whereIn(this.pk, list).select();
    let count = 0;
    for (const m of models) {
      if (await m.delete(force)) count++;
    }
    return count;
  }

  // ===== 关联定义 =====
  hasOne(RelatedModel, foreignKey, localKey) {
    return { type: 'hasOne', model: RelatedModel, foreignKey, localKey: localKey || this.constructor.pk };
  }

  hasMany(RelatedModel, foreignKey, localKey) {
    return { type: 'hasMany', model: RelatedModel, foreignKey, localKey: localKey || this.constructor.pk };
  }

  belongsTo(RelatedModel, foreignKey, ownerKey) {
    return { type: 'belongsTo', model: RelatedModel, foreignKey, ownerKey: ownerKey || RelatedModel.pk };
  }

  belongsToMany(RelatedModel, pivotTable, foreignKey, localKey) {
    return { type: 'belongsToMany', model: RelatedModel, pivotTable, foreignKey, localKey };
  }

  hasManyThrough(RelatedModel, ThroughModel, foreignKey, throughKey, localKey) {
    return {
      type: 'hasManyThrough',
      model: RelatedModel,
      through: ThroughModel,
      foreignKey,
      throughKey,
      localKey: localKey || this.constructor.pk
    };
  }

  hasOneThrough(RelatedModel, ThroughModel, foreignKey, throughKey, localKey) {
    return {
      type: 'hasOneThrough',
      model: RelatedModel,
      through: ThroughModel,
      foreignKey,
      throughKey,
      localKey: localKey || this.constructor.pk
    };
  }

  static async _eagerLoad(models, relations) {
    const sample = models[0];
    for (const relName of relations) {
      if (typeof sample[relName] !== 'function') continue;
      const def = sample[relName]();
      if (!def || !def.model) continue;

      if (def.type === 'hasOne' || def.type === 'hasMany') {
        const ids = [...new Set(models.map((m) => m._data[def.localKey]).filter((v) => v !== undefined))];
        if (ids.length === 0) continue;
        const rows = await def.model.whereIn(def.foreignKey, ids).select();
        const grouped = new Map();
        for (const r of rows) {
          const k = r._data[def.foreignKey];
          if (!grouped.has(k)) grouped.set(k, []);
          grouped.get(k).push(r);
        }
        for (const m of models) {
          const list = grouped.get(m._data[def.localKey]) || [];
          m._relations[relName] = def.type === 'hasOne' ? (list[0] || null) : list;
        }
      } else if (def.type === 'belongsTo') {
        const fks = [...new Set(models.map((m) => m._data[def.foreignKey]).filter((v) => v !== undefined))];
        if (fks.length === 0) continue;
        const rows = await def.model.whereIn(def.ownerKey, fks).select();
        const byId = new Map(rows.map((r) => [r._data[def.ownerKey], r]));
        for (const m of models) {
          m._relations[relName] = byId.get(m._data[def.foreignKey]) || null;
        }
      } else if (def.type === 'belongsToMany') {
        const ids = [...new Set(models.map((m) => m._data[this.pk]).filter((v) => v !== undefined))];
        if (ids.length === 0) continue;
        const db = this.db || _defaultDb;
        const ph = ids.map(() => '?').join(', ');
        const pivots = await db.query(
          `SELECT * FROM ${def.pivotTable} WHERE ${def.localKey} IN (${ph})`,
          ids,
          this.connection || db.config.default
        );
        const relIds = [...new Set(pivots.map((p) => p[def.foreignKey]))];
        const relRows = relIds.length > 0 ? await def.model.whereIn(def.model.pk, relIds).select() : [];
        const relMap = new Map(relRows.map((r) => [r._data[def.model.pk], r]));
        const grouped = new Map();
        for (const p of pivots) {
          const lk = p[def.localKey];
          const item = relMap.get(p[def.foreignKey]);
          if (!item) continue;
          if (!grouped.has(lk)) grouped.set(lk, []);
          grouped.get(lk).push(item);
        }
        for (const m of models) {
          m._relations[relName] = grouped.get(m._data[this.pk]) || [];
        }
      } else if (def.type === 'hasManyThrough' || def.type === 'hasOneThrough') {
        const ids = [...new Set(models.map((m) => m._data[def.localKey]).filter((v) => v !== undefined))];
        if (ids.length === 0) continue;
        const throughRows = await def.through.whereIn(def.foreignKey, ids).select();
        const throughIds = [...new Set(throughRows.map((t) => t._data[def.through.pk]))];
        const relRows = throughIds.length > 0 ? await def.model.whereIn(def.throughKey, throughIds).select() : [];
        const throughOwner = new Map(throughRows.map((t) => [t._data[def.through.pk], t._data[def.foreignKey]]));
        const grouped = new Map();
        for (const r of relRows) {
          const ownerId = throughOwner.get(r._data[def.throughKey]);
          if (!grouped.has(ownerId)) grouped.set(ownerId, []);
          grouped.get(ownerId).push(r);
        }
        for (const m of models) {
          const list = grouped.get(m._data[def.localKey]) || [];
          m._relations[relName] = def.type === 'hasOneThrough' ? (list[0] || null) : list;
        }
      }
    }
  }

  static async _eagerCount(models, relations) {
    const sample = models[0];
    for (const relName of relations) {
      if (typeof sample[relName] !== 'function') continue;
      const def = sample[relName]();
      if (!def || !def.model) continue;
      const countKey = `${snakeCase(relName)}_count`;
      if (def.type === 'hasMany' || def.type === 'hasOne') {
        const ids = [...new Set(models.map((m) => m._data[def.localKey]).filter((v) => v !== undefined))];
        if (ids.length === 0) continue;
        const rows = await def.model.whereIn(def.foreignKey, ids).select();
        const counts = new Map();
        for (const r of rows) {
          const k = r._data[def.foreignKey];
          counts.set(k, (counts.get(k) || 0) + 1);
        }
        for (const m of models) {
          m._data[countKey] = counts.get(m._data[def.localKey]) || 0;
        }
      }
    }
  }

  async save() {
    const Cls = this.constructor;
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const isUpdate = Boolean(this._data[Cls.pk]);

    if (typeof Cls.onBeforeWrite === 'function') await Cls.onBeforeWrite(this);
    if (isUpdate) {
      if (typeof Cls.onBeforeUpdate === 'function') await Cls.onBeforeUpdate(this);
      const raw = { ...this._data };
      delete raw[Cls.pk];
      const payload = Cls._prepareWriteData(raw, true);
      if (Cls.autoWriteTimestamp && Cls.updateTime) payload[Cls.updateTime] = now;
      await Cls.query().where(Cls.pk, this._data[Cls.pk]).update(payload);
      if (typeof Cls.onAfterUpdate === 'function') await Cls.onAfterUpdate(this);
    } else {
      if (typeof Cls.onBeforeInsert === 'function') await Cls.onBeforeInsert(this);
      if (Cls.autoWriteTimestamp) {
        if (Cls.createTime) this._data[Cls.createTime] = now;
        if (Cls.updateTime) this._data[Cls.updateTime] = now;
      }
      const payload = Cls._prepareWriteData(this._data, false);
      const id = await Cls.query().insertGetId(payload);
      this._data[Cls.pk] = id;
      if (typeof Cls.onAfterInsert === 'function') await Cls.onAfterInsert(this);
    }
    if (typeof Cls.onAfterWrite === 'function') await Cls.onAfterWrite(this);
    return true;
  }

  async delete(force = false) {
    const Cls = this.constructor;
    const id = this._data[Cls.pk];
    if (!id) return false;
    if (typeof Cls.onBeforeDelete === 'function') await Cls.onBeforeDelete(this);

    if (Cls.deleteTime && !force) {
      const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
      await Cls.query().where(Cls.pk, id).update({ [Cls.deleteTime]: now });
      this._data[Cls.deleteTime] = now;
    } else {
      await Cls.query().where(Cls.pk, id).delete();
    }
    if (typeof Cls.onAfterDelete === 'function') await Cls.onAfterDelete(this);
    return true;
  }

  async restore() {
    const Cls = this.constructor;
    const id = this._data[Cls.pk];
    if (!id || !Cls.deleteTime) return false;
    if (typeof Cls.onBeforeRestore === 'function') await Cls.onBeforeRestore(this);
    await Cls.withTrashed().where(Cls.pk, id).update({ [Cls.deleteTime]: null });
    this._data[Cls.deleteTime] = null;
    if (typeof Cls.onAfterRestore === 'function') await Cls.onAfterRestore(this);
    return true;
  }

  toArray() {
    return this.toJSON();
  }

  toJSON() {
    const Cls = this.constructor;
    const hidden = new Set([...(Cls.hidden || []), ...this._instanceHidden]);
    const visible = new Set([...(Cls.visible || []), ...this._instanceVisible]);
    const appendList = [...new Set([...(Cls.append || []), ...this._instanceAppend])];

    const out = {};
    for (const [k, v] of Object.entries(this._data)) {
      if (visible.size > 0 && !visible.has(k)) continue;
      if (hidden.has(k)) continue;
      out[k] = v;
    }

    // 映射字段输出
    for (const [alias, dbCol] of Object.entries(Cls.mapping || {})) {
      if (dbCol in this._data && !hidden.has(alias)) {
        out[alias] = this._data[dbCol];
      }
    }

    // 关联输出
    for (const [rk, rv] of Object.entries(this._relations)) {
      if (hidden.has(rk)) continue;
      if (Array.isArray(rv)) out[rk] = rv.map((i) => (i?.toJSON ? i.toJSON() : i));
      else out[rk] = rv?.toJSON ? rv.toJSON() : rv;
    }

    // 自动附带存在的 getXxxAttr 获取器字段（以及 append 显式指定的虚拟属性）
    const proto = Object.getPrototypeOf(this);
    for (const key of Object.getOwnPropertyNames(proto)) {
      const m = key.match(/^get(.+)Attr$/);
      if (m && typeof this[key] === 'function') {
        const attr = snakeCase(m[1]);
        if (!hidden.has(attr) && out[attr] === undefined) {
          out[attr] = this[key](this._data[attr], this._data);
        }
      }
    }
    for (const attr of appendList) {
      if (out[attr] === undefined) {
        out[attr] = this[attr];
      }
    }
    return out;
  }
}
