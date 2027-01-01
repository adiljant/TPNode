---
title: 调试
---

TPNode 提供一套对标 ThinkPHP 的轻量调试工具，帮助你在开发阶段快速定位慢查询、参数问题和模板报错。

## 1. 开启调试模式

在 `.env` 或 `config/app.js` 中控制：

```env
APP_DEBUG=true
```

或在 `config/app.js` 中：

```js
export default {
  debug: true
};
```

> 生产环境务必将 `debug` 设为 `false`，避免在错误页中暴露堆栈信息。

## 2. 页面 Trace 调试面板

在 `config/trace.js` 中启用后，当 `debug: true` 且响应类型为 `text/html` 时，框架会自动在 `</body>` 前注入一个可折叠的浮动 **Trace 面板**，实时展示：

- 当前请求方法、URL 与应用/控制器/操作
- 总耗时（ms）
- 进程内存占用（RSS MB）
- 当前请求执行的 **所有 SQL 语句、绑定参数与单条耗时**

```js
// config/trace.js
export default {
  enable: true
};
```

## 3. SQL 调试

### 方式一：单条查询只打印 SQL 不执行（`fetchSql()`）

```js
const sql = await this.db.name('posts')
  .where('status', 1)
  .order('id', 'desc')
  .limit(10)
  .fetchSql()
  .select();

console.log(sql);
// SELECT * FROM tp_posts WHERE status = ? ORDER BY id DESC LIMIT 10
```

### 方式二：全局监听所有 SQL

```js
app.db.listen((sql, params, durationMs) => {
  console.log(`[SQL ${durationMs}ms]`, sql, params);
});
```

在 `config/log.js` 中开启 `sql_log: true` 后，所有 SQL 还会自动写入 `runtime/logs/YYYY-MM-DD.log`。

## 4. 变量调试 `dump()`

框架内置 `dump()` 助手，会在控制台美化输出并返回格式化后的 JSON 字符串：

```js
import { dump } from '#tpnode';

dump({ user: await this.access.user(), query: this.request.get() });
```
