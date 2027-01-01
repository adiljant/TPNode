#!/usr/bin/env node
/**
 * TPNode 命令行脚手架与数据库迁移工具（对标 php think）
 * 用法示例：
 *   node tpnode.js migrate:run
 *   node tpnode.js migrate:rollback
 *   node tpnode.js migrate:status
 *   node tpnode.js make:controller index/Order
 *   node tpnode.js make:model common/Order
 *   node tpnode.js make:validate index/OrderValidate
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { App, ucfirst } from './framework/index.js';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const [, , cmd, target] = process.argv;

async function ensureMigrationsTable(db) {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS tp_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      run_time TEXT
    )
  `);
}

async function listMigrationFiles() {
  const dir = path.join(rootDir, 'database', 'migrations');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort();
}

async function runMigrations(db) {
  await ensureMigrationsTable(db);
  const doneRows = await db.query('SELECT name FROM tp_migrations');
  const done = new Set(doneRows.map((r) => r.name));
  const files = await listMigrationFiles();
  let count = 0;

  for (const file of files) {
    if (done.has(file)) continue;
    const mod = await import(pathToFileURL(path.join(rootDir, 'database', 'migrations', file)).href);
    if (typeof mod.up === 'function') {
      await mod.up(db);
      const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
      await db.execute('INSERT INTO tp_migrations (name, run_time) VALUES (?, ?)', [file, now]);
      console.log(`[migrated] ${file}`);
      count++;
    }
  }
  console.log(count > 0 ? `完成 ${count} 个迁移。` : '没有待执行的迁移。');
}

async function rollbackMigrations(db) {
  await ensureMigrationsTable(db);
  const rows = await db.query('SELECT name FROM tp_migrations ORDER BY id DESC LIMIT 1');
  if (rows.length === 0) {
    console.log('没有可回滚的迁移。');
    return;
  }
  const file = rows[0].name;
  const full = path.join(rootDir, 'database', 'migrations', file);
  if (fs.existsSync(full)) {
    const mod = await import(pathToFileURL(full).href);
    if (typeof mod.down === 'function') await mod.down(db);
  }
  await db.execute('DELETE FROM tp_migrations WHERE name = ?', [file]);
  console.log(`[rolled back] ${file}`);
}

async function statusMigrations(db) {
  await ensureMigrationsTable(db);
  const doneRows = await db.query('SELECT name, run_time FROM tp_migrations');
  const done = new Map(doneRows.map((r) => [r.name, r.run_time]));
  const files = await listMigrationFiles();
  for (const file of files) {
    const state = done.has(file) ? `已执行 (${done.get(file)})` : '待执行';
    console.log(`- ${file}: ${state}`);
  }
}

function makeFile(kind, spec) {
  if (!spec || !spec.includes('/')) {
    console.error(`请指定 应用/名称，例如: node tpnode.js make:${kind} index/Order`);
    process.exit(1);
  }
  const [appName, rawName] = spec.split('/');
  const clsName = ucfirst(rawName);
  let outFile = '';
  let content = '';

  if (kind === 'controller') {
    outFile = path.join(rootDir, 'app', appName, 'controller', `${clsName}.js`);
    content = `import { Controller } from '../../../framework/index.js';

export default class ${clsName} extends Controller {
  async index() {
    return this.success('${clsName} 控制器就绪');
  }
}
`;
  } else if (kind === 'model') {
    outFile = path.join(rootDir, 'app', appName, 'model', `${clsName}.js`);
    content = `import { Model } from '../../../framework/index.js';

export class ${clsName} extends Model {
  static table = 'tp_${rawName.toLowerCase()}';
  static autoWriteTimestamp = true;
}
`;
  } else if (kind === 'validate') {
    outFile = path.join(rootDir, 'app', appName, 'validate', `${clsName}.js`);
    content = `import { Validate } from '../../../framework/index.js';

export class ${clsName} extends Validate {
  constructor() {
    super();
    this.rule = {};
    this.message = {};
    this.scene = {};
  }
}
`;
  }

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  if (fs.existsSync(outFile)) {
    console.error(`文件已存在: ${outFile}`);
    process.exit(1);
  }
  fs.writeFileSync(outFile, content, 'utf8');
  console.log(`已创建: ${path.relative(rootDir, outFile)}`);
}

async function main() {
  if (!cmd) {
    console.log('TPNode CLI 可用命令:\n  migrate:run | migrate:rollback | migrate:status\n  make:controller <app>/<Name>\n  make:model <app>/<Name>\n  make:validate <app>/<Name>');
    return;
  }

  if (cmd.startsWith('make:')) {
    return makeFile(cmd.slice(5), target);
  }

  if (cmd.startsWith('migrate:')) {
    const app = new App(rootDir);
    await app.boot();
    try {
      if (cmd === 'migrate:run') await runMigrations(app.db);
      else if (cmd === 'migrate:rollback') await rollbackMigrations(app.db);
      else if (cmd === 'migrate:status') await statusMigrations(app.db);
      else console.error(`未知命令: ${cmd}`);
    } finally {
      await app.db.closeAll();
    }
    return;
  }

  console.error(`未知命令: ${cmd}`);
}

main();
