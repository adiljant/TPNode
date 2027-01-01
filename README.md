# TPNode

轻量、零编译、ThinkPHP 手感的 Node.js 原生 ESM 多应用 MVC 框架，附带完整 **Docusaurus v3** 中文开发手册（`website/`）。

## 核心特性

- **多应用 & 单/多入口**：`public/index.js`（单入口自动识别多应用）与 `public/admin.js`（绑定指定应用）
- **路由与伪静态后缀**：支持 `.html` / 多后缀、分组、中间件、RESTful 资源路由与 PATHINFO 自动解析
- **升级安全**：框架内核（`framework/`）与用户代码（`config/`、`extend/`、`app/common.js`、`app/common/`、`app/<app>/`）彻底分离
- **Request / Response 类**：链式响应、Cookie、重定向、文件下载、`onBeforeSend` 钩子
- **视图与布局**：基于 EJS，支持 `layout()`、`fn.xxx` 公共函数、模板缓存
- **多数据库与模型关联**：内置 SQLite（`sql.js` 纯 WASM 开箱即用）+ MySQL + PostgreSQL 适配器，支持 `hasOne`、`hasMany`、`belongsTo`、`belongsToMany`、`with()` 预载入、软删除、自动时间戳、获取器/修改器、字段隐藏
- **验证器与缓存**：ThinkPHP 风格规则与场景 `scene`；`memory` / `file` / `redis` 统一缓存门面
- **Docusaurus 文档站**：位于 `website/`，包含 18 篇中文开发手册与代码示例

## 快速启动

```bash
npm install
npm run seed
npm run dev
```

启动文档站：

```bash
cd website
npm install
npm start
```

运行自动化冒烟测试：

```bash
npm test
```
