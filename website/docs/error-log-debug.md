---
title: 错误和日志
---

TPNode 内置了统一异常处理、Bootstrap 风格的 HTTP 错误页（404 / 403 / 500 等）以及按天切分的文件日志系统。

## 1. 主动抛出 HTTP 错误 `abort()`

```js
import { Controller, abort, HttpError } from '#tpnode';

export default class Post extends Controller {
  async read(id) {
    const row = await this.db.name('posts').where('id', id).find();
    if (!row) {
      abort(404, '这篇文章不存在或已删除');
    }
    // 也可以直接 throw new HttpError(403, '无权查看私密文章');
    return this.display('blog/detail', { post: row });
  }
}
```

## 2. 内置 Bootstrap 错误页模板

系统自动区分请求类型：

- **浏览器请求（`Accept: text/html`）**：自动渲染内置 `framework/view/error.ejs`（Bootstrap 5 风格，零外部 CDN 依赖；仅当 `debug: true` 时展示暗色堆栈信息）。
- **API / AJAX 请求（`Accept: application/json`、`X-Requested-With: XMLHttpRequest` 或 JSON 请求）**：自动返回结构化 JSON：
  ```json
  {
    "code": 404,
    "msg": "这篇文章不存在或已删除"
  }
  ```

### 自定义 404 / 500 错误模板

在 `config/app.js` 中可以按状态码单独覆盖或全局替换：

```js
export default {
  // 按状态码指定（路径相对项目根目录）
  http_exception_template: {
    404: 'app/index/view/common/404.ejs',
    500: 'app/index/view/common/500.ejs'
  },
  // 全局默认错误模板（未命中上面状态码时使用）
  exception_tmpl: 'app/index/view/common/error.ejs'
};
```

自定义模板内可用变量：`status`、`title`、`msg`、`isDebug`、`stack`、`reqInfo`。

## 3. 自定义全局异常处理器

在 `public/index.js` 中：

```js
app.setExceptionHandler((err, ctx) => {
  const status = err.status || 500;
  return ctx.res.json({ code: status, msg: err.message, data: null }, status);
});

// 恢复默认行为
app.setExceptionHandler(null);
```

## 4. 日志记录（`LogManager`）

日志默认按天写入 `runtime/logs/YYYY-MM-DD.log`（配置见 `config/log.js`）：

```js
// 控制器内
this.log.info('用户登录', { uid: 1 });
this.log.warn('密码错误次数过多', { ip: this.request.ip() });
this.log.error('支付回调验签失败', { orderId: 'NO20270101' });
this.log.debug('调试参数', this.request.param());
```

在 `config/log.js` 中设置 `sql_log: true` 可将所有 SQL 语句一并记录进日志文件。

> 需要查看实时 Trace 面板、`fetchSql()` 与 `dump()` 用法，请阅读下一章 **调试**。
