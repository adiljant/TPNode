---
title: 命令行工具（CLI）
---

TPNode 内置零依赖命令行工具 `tpnode.js`，用于快速生成控制器/模型/验证器代码，以及执行数据库迁移。

## 常用命令一览

| 命令 | 说明 | npm 快捷脚本 |
| --- | --- | --- |
| `node tpnode.js list` | 查看所有可用命令 | `npm run cli -- list` |
| `node tpnode.js make:controller index/Post` | 生成控制器 `app/index/controller/Post.js` | - |
| `node tpnode.js make:model Article` | 生成模型 `app/common/model/Article.js` | - |
| `node tpnode.js make:validate index/ArticleValidate` | 生成验证器 `app/index/validate/ArticleValidate.js` | - |
| `node tpnode.js migrate:run` | 执行所有未运行的数据库迁移 | `npm run migrate` |
| `node tpnode.js migrate:rollback` | 回滚最近一次迁移 | `npm run migrate:rollback` |
| `node tpnode.js migrate:status` | 查看迁移执行状态 | `npm run migrate:status` |

## 数据库迁移示例

在 `database/migrations/` 下新建 `002_create_posts.js`：

```js
export async function up(db) {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS tp_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL DEFAULT 0,
      title VARCHAR(200) NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      status TINYINT NOT NULL DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

export async function down(db) {
  await db.execute('DROP TABLE IF EXISTS tp_posts');
}
```

然后执行：

```bash
npm run migrate
npm run migrate:status
```

需要撤销刚才的建表时：

```bash
npm run migrate:rollback
```

## 其他常用脚本

```bash
npm start            # 启动单入口多应用服务
npm run dev          # 使用 Node 原生 --watch 热重载启动
npm run start:admin  # 单独启动 admin 应用（多入口模式）
npm run seed         # 初始化示例数据
npm test             # 运行全部自动化冒烟测试
```
