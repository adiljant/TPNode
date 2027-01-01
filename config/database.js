import path from 'node:path';

export default {
  default: 'sqlite',
  connections: {
    sqlite: {
      type: 'sqlite',
      database: path.resolve('runtime/tpnode.sqlite'),
      prefix: 'tp_'
    },
    mysql: {
      type: 'mysql',
      host: process.env.DB_HOST || '127.0.0.1',
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'tpnode',
      prefix: 'tp_'
    },
    postgres: {
      type: 'postgres',
      host: process.env.PG_HOST || '127.0.0.1',
      port: Number(process.env.PG_PORT || 5432),
      user: process.env.PG_USER || 'postgres',
      password: process.env.PG_PASSWORD || '',
      database: process.env.PG_NAME || 'tpnode',
      prefix: 'tp_'
    }
  }
};
