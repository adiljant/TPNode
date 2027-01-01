---
id: changelog
title: 更新日志
sidebar_position: 21
---

## v1.0.0

- **核心架构**：纯原生 ESM 零编译启动，内核（`framework/`）与用户代码（`config/`、`extend/`、`app/common.js`、`app/common/`、`app/<app>/`）彻底分离，升级绝不覆盖自定义扩展与函数。
- **多应用与入口**：支持单入口自动识别多应用、多入口 `.bind(appName)` 独立部署。
- **路由与伪静态**：支持 `.html` / 多后缀、路由分组、RESTful 资源路由、路由验证 `.validate()`、路由请求缓存 `.cache(ttl)`。
- **控制器**：支持基础控制器（`initialize()`、`emptyAction()`）、空控制器（`Error.js`）、资源控制器（`ResourceController`）、控制器中间件（`only` / `except`）。
- **请求与响应**：统一为 `this.request` / `this.response`；补全参数绑定、输入过滤、请求缓存 ETag/304、JSONP/XML、Cookie、重定向、磁盘/内存文件下载。
- **数据库与模型**：内置 SQLite（纯 WASM `sql.js` 开箱即用）、MySQL、PostgreSQL 适配器，支持分布式读写分离、全套链式操作、时间/聚合/子查询、事务、SQL 监听与事件；模型支持四大关联、远程一对多/一对一、`withCount()`、软删除与恢复、查询范围、搜索器、只读/JSON/类型转换/映射字段。
- **验证、日志、调试与扩展**：支持动态场景、验证分组、路由验证、表单令牌；内置按天切分日志、可折叠 Trace 悬浮调试面板、`dump()` / `abort()`；内置 Session、Cookie、多语言、零依赖 `multipart/form-data` 文件上传、SVG 验证码与 `tpnode.js` 命令行迁移/代码生成工具。
- **文档站**：配套 Docusaurus v3 中文完全开发手册（`website/`）。

## v1.2.0

- **权限控制**：新增 Typecho 风格的 `Access` 模块（`framework/Access.js`）与默认配置 `config/access.js`，支持登录会话轮换（`Session.regenerate()`）、角色通配符权限、资源归属检查、CSRF 令牌、IP 黑白名单及防开放重定向，附 SQLite / MySQL / PostgreSQL 建表 SQL 文档。
- **路径别名**：配置 Node.js 原生 `package.json` `"imports"` 与 `jsconfig.json`，业务代码全面迁移至 `#tpnode` / `#model` / `#middleware` / `#app/*` 别名。
- **URL 默认后缀**：`Router.buildUrl()`、`Controller.url()` 与模板 `url()` 默认继承 `config/route.js` 的 `url_html_suffix`。
- **Bootstrap 系统模板**：新增内置 `framework/view/jump.ejs` 与 `framework/view/error.ejs`（零 CDN 依赖）；`this.success()` / `this.error()` 自动识别 JSON 与浏览器页面。
- **视图增强**：`View.js` 新增 `root` 选项，支持 `<%- include('/layout/head') %>` 根路径引入。
- **文档重组**：按 17 个一级目录重组 `website/sidebars.js`，新增 `imports-alias.md`、`debug.md`、`cli.md`，全面补充新手教程与示例。
