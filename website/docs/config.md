---
id: config
title: 配置与环境变量（Config & Env）
sidebar_position: 4
---

TPNode 的配置体系对标 **ThinkPHP 8.0**：同时支持 **`.env` 环境变量（含 `[SECTION]` INI 语法）** 和 **`ConfigManager` 点语法动态配置管理**。

## 1. 环境变量（`.env`）

项目根目录已内置模板文件 `.example.env`，复制为 `.env` 即可自动加载（框架零依赖解析，支持 `#` / `;` 注释、`[SECTION]` 分组、布尔/数字自动转换）：

```ini
APP_DEBUG = true
APP_PORT = 3000

[DATABASE]
TYPE = sqlite
HOSTNAME = 127.0.0.1
HOSTPORT = 3306
DATABASE = tpnode
USERNAME = root
PASSWORD =
CHARSET = utf8mb4
PREFIX = tp_

[LANG]
DEFAULT_LANG = zh-cn
```

在控制器或配置文件中读取（大小写不敏感，点号自动转下划线）：

```javascript
// 在控制器中
const isDebug = this.env.get('APP_DEBUG', false);
const dbHost = this.env.get('database.hostname', '127.0.0.1'); // 自动映射 DATABASE_HOSTNAME
const hasPort = this.env.has('APP_PORT');

// 运行时临时设置
this.env.set('CUSTOM_FLAG', true);
```

## 2. 配置文件目录（`config/`）

所有配置文件放在 `config/` 目录，文件名即一级配置名，启动时自动与默认配置深度合并：

```javascript
// config/app.js
export default {
  name: '我的网站',
  debug: true,
  default_app: 'index',
  multi_app: true,
  port: 3000,
  host: '0.0.0.0',
};
```

## 3. 配置读取、检测与动态设置（`this.config`）

`this.config` 是 `ConfigManager` 实例，同时兼容 **ThinkPHP 8.0 点语法** 和 **直接属性访问**：

```javascript
// 1. 点语法读取（支持默认值）
const debug = this.config.get('app.debug', false);
const dbPrefix = this.config.get('database.connections.sqlite.prefix', 'tp_');

// 2. 直接属性访问（同样支持）
const appName = this.config.app.name;

// 3. 检测配置是否存在
if (this.config.has('cache.stores.redis')) {
  // ...
}

// 4. 动态设置单项或合并整段配置
this.config.set('app.debug', false);
this.config.set({ port: 4000, name: '新名称' }, 'app');

// 5. 运行时加载额外配置文件
await this.config.load('config/custom.js', 'custom');

// 6. 读取全部配置
const all = this.config.all();
```

## 4. 路由与伪静态配置（`config/route.js`）

```javascript
export default {
  url_html_suffix: ['html', 'htm'],
  default_controller: 'index',
  default_action: 'index',
  empty_controller: 'Error',
  request_cache: false,
  request_cache_expire: 60,
};
```
