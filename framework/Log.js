import fs from 'node:fs';
import path from 'node:path';

export class LogManager {
  constructor(config = {}) {
    this.config = {
      default: 'file',
      path: path.resolve('runtime/logs'),
      levels: ['debug', 'info', 'notice', 'warning', 'error', 'sql'],
      format: 'text', // 'text' | 'json'
      console: false,
      ...config
    };
    this._buffer = [];
  }

  _logFilePath(level = 'info') {
    const day = new Date().toISOString().slice(0, 10);
    return path.join(this.config.path, `${day}.log`);
  }

  _formatEntry(level, message, context = {}) {
    const time = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const text = typeof message === 'string' ? message : JSON.stringify(message);
    if (this.config.format === 'json') {
      return JSON.stringify({ time, level, message: text, ...context }) + '\n';
    }
    const ctxStr = Object.keys(context).length > 0 ? ` ${JSON.stringify(context)}` : '';
    return `[${time}] [${String(level).toUpperCase()}] ${text}${ctxStr}\n`;
  }

  record(message, level = 'info', context = {}) {
    this._buffer.push({ message, level, context, time: Date.now() });
    return this;
  }

  write(message, level = 'info', context = {}) {
    const lv = String(level).toLowerCase();
    if (!this.config.levels.includes(lv)) return false;

    const line = this._formatEntry(lv, message, context);
    if (this.config.console) {
      if (lv === 'error') console.error(line.trim());
      else if (lv === 'warning') console.warn(line.trim());
      else console.log(line.trim());
    }

    if (this.config.default === 'file') {
      fs.mkdirSync(this.config.path, { recursive: true });
      fs.appendFileSync(this._logFilePath(lv), line, 'utf8');
    }
    return true;
  }

  flush() {
    for (const item of this._buffer) {
      this.write(item.message, item.level, item.context);
    }
    this._buffer = [];
  }

  debug(msg, ctx) { return this.write(msg, 'debug', ctx); }
  info(msg, ctx) { return this.write(msg, 'info', ctx); }
  notice(msg, ctx) { return this.write(msg, 'notice', ctx); }
  warning(msg, ctx) { return this.write(msg, 'warning', ctx); }
  error(msg, ctx) { return this.write(msg, 'error', ctx); }
  sql(msg, ctx) { return this.write(msg, 'sql', ctx); }
}
