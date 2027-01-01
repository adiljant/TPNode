export class PostgresAdapter {
  constructor(config = {}) {
    this.config = config;
    this.pool = null;
    this.placeholder = '$';
    this.quote = '"';
  }

  async connect() {
    if (this.pool) return this.pool;
    const pg = await import('pg');
    const Pool = pg.Pool || pg.default?.Pool;
    this.pool = new Pool({
      host: this.config.host || '127.0.0.1',
      port: this.config.port || 5432,
      user: this.config.user || 'postgres',
      password: this.config.password || '',
      database: this.config.database || '',
      max: this.config.poolSize || 10
    });
    return this.pool;
  }

  _normalize(sql) {
    let i = 0;
    return sql.replace(/\?/g, () => `$${++i}`);
  }

  async query(sql, params = []) {
    const pool = await this.connect();
    const res = await pool.query(this._normalize(sql), params);
    return res.rows;
  }

  async execute(sql, params = []) {
    const pool = await this.connect();
    const res = await pool.query(this._normalize(sql), params);
    return {
      affectedRows: res.rowCount ?? 0,
      insertId: res.rows?.[0]?.id ?? 0
    };
  }

  async close() {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
    }
  }
}
