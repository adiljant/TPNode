---
id: structure
title: 目录结构
sidebar_position: 3
---

TPNode 的目录设计遵循一个核心原则：**框架内核与业务代码物理隔离**。

```text
tpnode/
├── framework/          # 【框架内核】升级时只替换此目录，绝不碰用户代码
│   ├── index.js        # 统一导出
│   ├── App.js          # 启动器、多应用调度、公共函数/扩展自动挂载
│   ├── Router.js       # 路由引擎（后缀、分组、中间件、资源路由）
│   ├── Request.js      # 请求封装
│   ├── Response.js     # 响应封装
│   ├── Controller.js   # 基础控制器
│   ├── View.js         # EJS 视图与布局引擎
│   ├── Model.js        # ORM 模型与关联
│   ├── Cache.js        # 统一缓存（memory / file / redis）
│   ├── Validate.js     # 声明式验证器
│   ├── Middleware.js   # 洋葱模型中间件
│   ├── helpers.js      # 内置工具函数
│   └── db/             # Db 管理、QueryBuilder 与多库适配器
│
├── config/             # 【用户配置】升级不覆盖
├── extend/             # 【用户自定义扩展】升级不覆盖
├── app/                # 【用户业务代码】升级不覆盖
│   ├── common.js       # 全局公共函数
│   ├── common/         # 公共模块（跨应用共享 model / service / middleware）
│   ├── index/          # 前台应用
│   └── admin/          # 后台应用
│
├── public/             # 【唯一对外公开的 Web 根目录】
│   ├── index.js        # 单入口
│   ├── admin.js        # 多入口（绑定 admin）
│   └── static/         # CSS / JS / 图片等静态资源
├── runtime/            # 缓存、SQLite 文件、日志、临时文件
├── scripts/            # 初始化脚本
├── test/               # 测试脚本
└── website/            # Docusaurus 完全开发手册
```

## 安全隔离说明

所有 `.js` 控制器、模型、配置和 `.ejs` 模板都在 `public/` **外面**。访客直接请求 `/config/database.js` 或 `/app/index/controller/Index.js` 只会得到 `404`。
