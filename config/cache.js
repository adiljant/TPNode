import path from 'node:path';

export default {
  default: 'file',
  prefix: 'tpnode:',
  stores: {
    memory: { type: 'memory' },
    file: {
      type: 'file',
      path: path.resolve('runtime/cache')
    },
    redis: {
      type: 'redis',
      host: process.env.REDIS_HOST || '127.0.0.1',
      port: Number(process.env.REDIS_PORT || 6379)
    }
  }
};
