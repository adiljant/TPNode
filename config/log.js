import path from 'node:path';

export default {
  default: 'file',
  path: path.resolve('runtime/logs'),
  levels: ['debug', 'info', 'notice', 'warning', 'error', 'sql'],
  format: 'text', // 支持 'text' 或 'json'
  console: false
};
