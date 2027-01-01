---
id: response
title: 响应（Response）
sidebar_position: 10
---

在控制器中通过 `this.response` 访问，所有设置方法均支持链式调用（底层同时保留 `this.res` 别名）。覆盖 **响应输出、响应参数、重定向、文件下载** 4 大部分。

## 1. 响应输出

```javascript
// HTML 输出
return this.response.html('<h1>Hello TPNode</h1>');

// JSON 输出
return this.response.json({ code: 0, msg: 'ok', data: [1, 2, 3] });

// JSONP 输出（默认回调函数名 callback）
return this.response.jsonp({ ok: true }, this.request.get('callback', 'callback'));

// XML 输出（支持对象或原生 XML 字符串）
return this.response.xml({ code: 0, msg: 'ok', items: ['a', 'b'] }, 'result');

// 纯文本输出并指定状态码
return this.response.code(201).text('Created');

// 304 Not Modified
return this.response.notModified();
```

## 2. 响应参数

```javascript
return this.response
  .code(201)                              // 状态码（别名 status()）
  .contentType('application/json')        // Content-Type（默认 utf-8）
  .header('X-Powered-By', 'TPNode')       // 单个 Header
  .header({ 'X-Trace-Id': 'abc123' })     // 批量 Header
  .allowCache(false)                      // 禁用缓存（或 allowCache(true, 3600)）
  .expires(600)                           // 10 分钟后过期
  .eTag('"v1-etag"')                      // 设置 ETag
  .lastModified(new Date())               // 设置 Last-Modified
  .cookie('theme', 'dark', { maxAge: 86400 * 7, httpOnly: true, sameSite: 'Lax' })
  .clearCookie('old_token')               // 删除 Cookie
  .json({ status: this.response.getCode(), ok: true });
```

## 3. 重定向

```javascript
// 默认 302 临时跳转
return this.response.redirect('/blog/1.html');

// 301 永久跳转
return this.response.redirect('/new-url', 301);

// 跳回来源页（无 Referer 时回退到指定路径）
return this.response.redirectBack(this.request, '/');
```

## 4. 文件下载

### 下载磁盘文件

```javascript
// 强制下载附件（自动识别 MIME、Content-Length、ETag）
return this.response.download('runtime/report.pdf', '月度报表.pdf', {
  expire: 300,   // 缓存过期秒数
  force: true,   // 设为 false 可浏览器内联预览（如图片/PDF）
});
```

### 直接下载内存数据（无需落盘）

```javascript
const csv = 'id,name\n1,alice\n2,bob\n';
return this.response.downloadData(csv, 'users.csv');
```
