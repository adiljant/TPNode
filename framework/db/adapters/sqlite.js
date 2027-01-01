import fs from 'node:fs';
import path from 'node:path';
import initSqlJs from 'sql.js';

export class SqliteAdapter {
  constructor(config = {}) {
    this.config = config;
    this.dbPath = config.database || ':memory:';
    this.db = null;
    this._initPromise = null;
    this.placeholder = '?';
    this.quote = '`';
  }

  async connect() {
    if (this.db) return this.db;
    if (this._initPromise) return this._initPromise;
    this._initPromise = (async () => {
      const SQL = await initSqlJs();
      if (this.dbPath !== ':memory:' && fs.existsSync(this.dbPath)) {
        const buf = fs.readFileSync(this.dbPath);
        this.db = new SQL.Database(buf);
      } else {
        this.db = new SQL.Database();
        if (this.dbPath !== ':memory:') {
          fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
          this._persist();
        }
      }
      return this.db;
    })();
    return this._initPromise;
  }

  _persist() {
    if (!this.db || this.dbPath === ':memory:') return;
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    const data = this.db.export();
    fs.writeFileSync(this.dbPath, Buffer.from(data));
  }

  async query(sql, params = []) {
    const db = await this.connect();
    const stmt = db.prepare(sql);
    try {
      if (params.length > 0) stmt.bind(params);
      const rows = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject());
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  async execute(sql, params = []) {
    const db = await this.connect();
    db.run(sql, params);
    const changes = db.getRowsModified();
    let insertId = 0;
    const isInsert = /^\s*INSERT\b/i.test(sql);
    if (isInsert) {
      const res = db.exec('SELECT last_insert_rowid() AS id');
      insertId = res[0]?.values?.[0]?.[0] ?? 0;
    }
    this._persist();
    return { affectedRows: changes, insertId };
  }

  async close() {
    if (this.db) {
      this._persist();
      this.db.close();
      this.db = null;
      this._initPromise = null;
    }
  }
}
