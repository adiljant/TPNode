export class MysqlAdapter {
  constructor(config = {}) {
    this.config = config;
    this.pool = null;
    this.placeholder = '?';
    this.quote = '`';
  }

  async connect() {
    if (this.pool) return this.pool;
    const mysql = await import('mysql2/promise');
    this.pool = mysql.createPool({
      host: this.config.host || '127.0.0.1',
      port: this.config.port || 3306,
      user: this.config.user || 'root',
      password: this.config.password || '',
      database: this.config.database || '',
      charset: this.config.charset || 'utf8mb4',
      waitForConnections: true,
      connectionLimit: this.config.poolSize || 10
    });
    return this.pool;
  }

  async query(sql, params = []) {
    const pool = await this.connect();
    const [rows] = await pool.execute(sql, params);
    return rows;
  }

  async execute(sql, params = []) {
    const pool = await this.connect();
    const [result] = await pool.execute(sql, params);
    return {
      affectedRows: result.affectedRows ?? 0,
      insertId: result.insertId ?? 0
    };
  }

  async close() {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
    }
  }
}
