---
id: middleware
title: 中间件
sidebar_position: 8
---

TPNode 内置标准**洋葱模型**异步中间件，支持全局中间件和路由/分组级中间件。

## 1. 编写中间件

```javascript
// app/common/middleware/AuthMiddleware.js
export async function AuthMiddleware(ctx, next) {
  const token = ctx.req.header('authorization');
  if (!token) {
    return ctx.res.json({ code: 401, msg: '请先登录' }, 401);
  }
  ctx.user = { id: 1, name: 'alice' };
  await next();
}
```

## 2. 响应发送前修改 Header（`onBeforeSend`）

控制器调用 `res.json()` 或 `res.html()` 时响应头会立即写入，因此记录耗时等后置逻辑建议使用 `ctx.res.onBeforeSend()`：

```javascript
// app/common/middleware/LogMiddleware.js
export async function LogMiddleware(ctx, next) {
  const start = Date.now();
  ctx.res.onBeforeSend((res) => {
    res.header('X-Response-Time', `${Date.now() - start}ms`);
  });
  await next();
}
```

## 3. 注册全局中间件

```javascript
// public/index.js
import { App } from '../framework/index.js';
import { LogMiddleware } from '../app/common/middleware/LogMiddleware.js';

const app = new App(rootDir);
app.use(LogMiddleware);
app.run();
```

## 4. 在单条路由或分组上挂载

```javascript
Route.get('/profile', 'user/profile').middleware(AuthMiddleware);

Route.group('/admin/api', (r) => {
  r.get('/stats', 'stats/index');
}, [AuthMiddleware, LogMiddleware]);
```
