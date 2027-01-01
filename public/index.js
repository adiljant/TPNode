// 单入口：自动按 URL 第一段识别多应用（如 /admin -> admin 应用）
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { App } from '#tpnode';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = new App(rootDir);
app.run();
