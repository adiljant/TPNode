---
id: request
title: 请求（Request）
sidebar_position: 9
---

TPNode 的 `Request` 类完整对齐 ThinkPHP 手册中的 8 个常用能力：**请求对象、请求信息、输入变量、请求类型、HTTP头信息、伪静态、参数绑定、请求缓存**。

## 1. 请求对象

在控制器中通过 `this.request` 访问，在路由闭包中通过参数 `req` 访问：

```javascript
export default class Demo extends Controller {
  async index() {
    // 直接使用 this.request
    return this.json({ url: this.request.fullUrl() });
  }
}

// 路由闭包
Route.get('/ping', (req, res) => {
  return res.json({ ip: req.ip() });
});
```

## 2. 请求信息

```javascript
this.request.domain();    // "http://127.0.0.1:3000"
this.request.scheme();    // "http" 或 "https"
this.request.host();      // "127.0.0.1:3000"
this.request.port();      // 3000
this.request.protocol();  // "HTTP/1.1"
this.request.fullUrl();   // "http://127.0.0.1:3000/blog/1.html?ref=home"
this.request.baseUrl();   // "/blog/1.html"
this.request.pathinfo();  // "blog/1"
this.request.subDomain(); // "admin"（如 admin.example.com）
this.request.ip();        // 客户端 IP（自动识别 x-forwarded-for）
this.request.time();      // 秒级时间戳（传 true 返回毫秒）
```

## 3. 输入变量

支持 `get`、`post`、`put`、`delete`、`route`、`param`，第三个参数支持内置过滤器（`'trim'` / `'int'` / `'float'` / `'lower'` / `'upper'` 或自定义函数）：

```javascript
// 基础读取
const page = this.request.get('page', 1, 'int');
const name = this.request.post('name', '', 'trim');
const id = this.request.route('id', 0, 'int');
const all = this.request.param(); // 优先级：route > body > query

// 存在性判断
if (this.request.has('keyword', 'get')) {
  // ...
}

// 白名单 / 黑名单批量提取
const data = this.request.only(['title', 'content'], 'post');
const safe = this.request.except(['_token', 'confirm_password'], 'post');

// 全局输入过滤
this.request.filter('trim');

// 获取原始请求体文本（如微信支付回调、Webhook 验签）
const rawBody = this.request.getContent();
```

## 4. 请求类型

```javascript
this.request.isGet();
this.request.isPost();
this.request.isPut();
this.request.isDelete();
this.request.isPatch();
this.request.isHead();
this.request.isOptions();
this.request.isAjax();    // X-Requested-With 或 Accept: application/json
this.request.isPjax();    // X-PJAX 请求头
this.request.isJson();    // Content-Type: application/json
this.request.isMobile();  // 根据 User-Agent 识别移动端
this.request.isSsl();     // HTTPS 或 x-forwarded-proto: https
```

## 5. HTTP 头信息

```javascript
const ua = this.request.userAgent();
const ref = this.request.referer();
const ct = this.request.contentType();
const token = this.request.bearerToken(); // 自动解析 "Bearer <token>"
const allHeaders = this.request.headers();
const custom = this.request.header('x-request-id', '');
```

## 6. 伪静态

```javascript
const ext = this.request.getExt();         // "html" / "htm" / ""
const has = this.request.hasExt();         // true / false
const isHtml = this.request.isExt('html'); // true / false
```

## 7. 参数绑定

控制器 Action 支持直接按形参名接收路由 / Query / POST 参数，同时完全兼容传统 `(req, res)` 写法：

```javascript
export default class ReqDemo extends Controller {
  // 访问 /cached/greet/alice?age=25 自动绑定 name='alice', age='25'
  async greet(name = 'guest', age) {
    return this.success('参数绑定成功', { name, age: Number(age) });
  }

  // 也可以和 req / res 混用
  async show(id, req, res) {
    return res.json({ id, method: req.method });
  }
}
```

## 8. 请求缓存

支持**路由级请求缓存**和**全局请求缓存**（仅对 `GET` 生效），内置 `ETag` 与 `304 Not Modified` 协商缓存。

### 方式一：路由级 `.cache(ttl, key)`

```javascript
// 缓存 60 秒
Route.get('/blog/:id', 'blog/detail').ext('html').cache(60);

// 自定义缓存键
Route.get('/cached/greet/:name', 'reqDemo/greet')
  .cache(120, (req) => `greet:${req.route('name')}`);
```

### 方式二：全局开启（`config/route.js`）

```javascript
export default {
  request_cache: true,
  request_cache_expire: 60,
};
```

命中缓存时响应头会带上 `X-Request-Cache: HIT`、`ETag` 和 `Cache-Control`；客户端再次携带相同的 `If-None-Match` 请求时会直接返回 `304 Not Modified`。
