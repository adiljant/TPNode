---
id: multi-app
title: 多应用、单入口与多入口
sidebar_position: 6
---

TPNode 同时支持**多应用单入口**和**多入口应用绑定**。

## 1. 单入口多应用（`public/index.js`）

```javascript
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { App } from '../framework/index.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = new App(rootDir);
app.run(3000);
```

访问规则（当 `config/app.js` 中 `multi_app: true`）：
- `/` -> `index` 应用（默认应用）
- `/blog/1.html` -> `index` 应用
- `/admin` -> 自动识别 `app/admin/`，进入 `admin` 应用
- `/admin/user/list.html` -> `admin` 应用下的 `User.list()`

## 2. 多入口绑定指定应用（`public/admin.js`）

当你希望把后台或 API 独立部署在不同端口或子域名（如 `admin.example.com`）时，只需在入口文件调用 `.bind('admin')`：

```javascript
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { App } from '../framework/index.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = new App(rootDir).bind('admin');
app.run(3001);
```

此时访问 `http://127.0.0.1:3001/` 和 `http://127.0.0.1:3001/user/list` 都会直接路由到 `admin` 应用，不需要 URL 中再带 `/admin` 前缀。

## 3. 新增一个应用（如 `api`）

只需新建目录即可自动生效：

```text
app/api/
├── controller/
│   └── Index.js
├── route/
│   └── app.js
└── view/
```

访问 `/api/index/index` 即可命中新应用，无需修改任何中心注册表。
