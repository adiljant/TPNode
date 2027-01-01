import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { App } from '../framework/index.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = new App(rootDir);
await app.boot();

await app.db.execute(`DROP TABLE IF EXISTS tp_user_role`);
await app.db.execute(`DROP TABLE IF EXISTS tp_post`);
await app.db.execute(`DROP TABLE IF EXISTS tp_profile`);
await app.db.execute(`DROP TABLE IF EXISTS tp_role`);
await app.db.execute(`DROP TABLE IF EXISTS tp_user`);

await app.db.execute(`
  CREATE TABLE tp_user (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    password TEXT NOT NULL,
    status INTEGER DEFAULT 1,
    create_time TEXT,
    update_time TEXT
  )
`);
await app.db.execute(`
  CREATE TABLE tp_profile (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    bio TEXT,
    city TEXT
  )
`);
await app.db.execute(`
  CREATE TABLE tp_role (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    label TEXT
  )
`);
await app.db.execute(`
  CREATE TABLE tp_user_role (
    user_id INTEGER NOT NULL,
    role_id INTEGER NOT NULL
  )
`);
await app.db.execute(`
  CREATE TABLE tp_post (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    status INTEGER DEFAULT 1,
    create_time TEXT,
    update_time TEXT,
    delete_time TEXT
  )
`);

const now = app.ext.DateHelper.now();
const u1 = await app.db.name('user').insertGetId({ username: 'alice', password: 'secret', status: 1, create_time: now, update_time: now });
const u2 = await app.db.name('user').insertGetId({ username: 'bob', password: 'secret', status: 1, create_time: now, update_time: now });

await app.db.name('profile').insert({ user_id: u1, bio: '全栈开发者，喜欢简洁的框架', city: '上海' });
await app.db.name('profile').insert({ user_id: u2, bio: '后端工程师，前 ThinkPHP 用户', city: '深圳' });

const rAdmin = await app.db.name('role').insertGetId({ name: 'admin', label: '管理员' });
const rEditor = await app.db.name('role').insertGetId({ name: 'editor', label: '编辑' });

await app.db.name('user_role').insert({ user_id: u1, role_id: rAdmin });
await app.db.name('user_role').insert({ user_id: u1, role_id: rEditor });
await app.db.name('user_role').insert({ user_id: u2, role_id: rEditor });

await app.db.name('post').insert({ user_id: u1, title: '欢迎使用 TPNode', content: '零编译启动，原生支持多应用、单/多入口、伪静态路由后缀与关联模型。', status: 1, create_time: now, update_time: now });
await app.db.name('post').insert({ user_id: u2, title: '从 ThinkPHP 平滑迁移', content: 'Db.name / Model.with / Validate scene / Cache.remember，肌肉记忆无缝衔接。', status: 1, create_time: now, update_time: now });

await app.db.closeAll();
console.log('TPNode 示例数据初始化完成！');
