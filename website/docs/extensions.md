---
id: extensions
title: 扩展库与命令行（迁移/验证码/高并发）
sidebar_position: 19
---

对应 ThinkPHP 扩展库章节，TPNode 提供开箱即用的 **数据库迁移工具、CLI 代码生成器、SVG 图形验证码**，并天然具备类似 **Workerman / Swoole** 的常驻内存高并发能力。

## 1. 数据库迁移工具（`tpnode.js`）

迁移文件放在 `database/migrations/`，命名按序号递增（如 `001_create_demo_notes.js`），导出 `up(db)` 和 `down(db)`：

```javascript
// database/migrations/001_create_demo_notes.js
export async function up(db) {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS tp_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      body TEXT,
      create_time TEXT
    )
  `);
}

export async function down(db) {
  await db.execute('DROP TABLE IF EXISTS tp_notes');
}
```

常用命令：

```bash
node tpnode.js migrate:run        # 执行所有未运行的迁移（或 npm run migrate）
node tpnode.js migrate:status     # 查看迁移状态
node tpnode.js migrate:rollback   # 回滚最近一次迁移
```

## 2. CLI 代码生成器

```bash
node tpnode.js make:controller index/Order
node tpnode.js make:model common/Order
node tpnode.js make:validate index/OrderValidate
```

## 3. 图形验证码（`Captcha`，零依赖 SVG）

无需安装 `canvas` 或 ImageMagick，直接生成带干扰线和随机旋转角度的 SVG 验证码：

```javascript
import { Controller, Captcha } from '../../../framework/index.js';

export default class Auth extends Controller {
  // 生成验证码
  async captcha() {
    const { id, svg } = await Captcha.create(this.cache, { length: 4, width: 120, height: 40 });
    this.response.header('X-Captcha-Id', id);
    return this.response.contentType('image/svg+xml').send(svg);
  }

  // 一次性校验验证码
  async login() {
    const { captcha_id, captcha_code } = this.request.post();
    const ok = await Captcha.check(this.cache, captcha_id, captcha_code);
    if (!ok) {
      return this.error('验证码错误或已过期', 422);
    }
    return this.success('验证码通过');
  }
}
```

## 4. 为什么不需要 Workerman / Swoole？

PHP 需要 Workerman 或 Swoole，是因为传统 PHP-FPM 每次请求结束都会销毁进程内存；而 **Node.js 本身就是常驻内存的事件驱动异步运行时**，天然拥有同等能力。

如果想利用多核 CPU（类似 Swoole 多 Worker 进程），直接用 **PM2 集群模式** 启动即可：

```bash
pm2 start public/index.js -i max --name tpnode-web
```
