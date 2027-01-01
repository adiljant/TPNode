// 多入口示例：强制绑定 admin 应用，独立运行在 3001 端口
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { App } from '#tpnode';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = new App(rootDir).bind('admin');
app.run(3001);
