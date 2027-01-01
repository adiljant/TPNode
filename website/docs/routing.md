---
id: routing
title: 路由（Routing）
sidebar_position: 7
---

TPNode 的路由系统完整覆盖 ThinkPHP 常用特性：**路由定义、变量规则、路由地址、路由参数、路由中间件、路由分组、资源路由、域名路由、MISS 路由、跨域请求（CORS）、URL 生成**。

## 1. 路由定义与路由地址

每个应用在 `app/<appName>/route/app.js` 中注册路由：

```javascript
export default function registerRoutes(Route) {
  Route.get('/', 'index/index');
  Route.post('/blog/create', 'blog/createPost');
  Route.put('/blog/:id', 'blog/update');
  Route.delete('/blog/:id', 'blog/delete');
  Route.patch('/blog/:id', 'blog/patch');
  Route.any('/health', 'index/health');
  Route.rule('/custom', 'index/custom', 'GET');

  // 闭包响应
  Route.get('/ping', (req, res) => res.json({ pong: true }));

  // 重定向快捷路由
  Route.redirect('/old-home', '/', 301);
}
```

## 2. 变量规则（`pattern`）

使用正则约束路径参数，不匹配时不会命中该路由：

```javascript
Route.get('/blog/:id', 'blog/detail')
  .pattern({ id: '\\d+' })
  .ext(['html', 'htm', '']);
```

## 3. 路由参数

```javascript
Route.get('/api/secret/:id', 'blog/detail')
  .name('secret_detail')          // 命名路由（用于 URL 生成）
  .ext('html')                    // 伪静态后缀限制
  .append({ from: 'route' })      // 附加隐式参数
  .https(true)                    // 仅 HTTPS 可访问
  .ajax(true)                     // 仅 AJAX 可访问
  .validate(PostValidate, 'read') // 路由验证
  .cache(60);                     // 路由请求缓存
```

## 4. 路由中间件与分组

```javascript
import { LogMiddleware } from '../../common/middleware/LogMiddleware.js';

Route.group('/api', (r) => {
  r.get('/users', 'blog/users').allowCrossDomain();
  r.post('/posts', 'blog/createPost').middleware(LogMiddleware);
}, [LogMiddleware]);
```

## 5. 资源路由

一行代码生成 7 条标准 RESTful 路由：

```javascript
Route.resource('articles', 'article');
```

## 6. 域名路由

支持按完整域名或子域名绑定路由：

```javascript
Route.domain('admin', (r) => {
  r.get('/', 'index/index');
});

Route.domain('api.example.com', (r) => {
  r.get('/v1/users', 'blog/users');
});
```

## 7. MISS 路由

当当前应用下所有路由都未命中时，交由 MISS 路由兜底（不会回退到 PATHINFO）：

```javascript
Route.miss((req, res) => {
  return res.code(404).json({ code: 404, msg: `未找到路由: ${req.rawPath}` });
});
```

## 8. 跨域请求（CORS）

在单条路由上调用 `.allowCrossDomain()` 即可自动注入 CORS 响应头，并自动响应 `OPTIONS` 预检请求（返回 `204`）：

```javascript
// 允许全部来源
Route.get('/api/public', 'blog/users').allowCrossDomain();

// 精细控制
Route.post('/api/auth', 'blog/createPost').allowCrossDomain({
  origin: 'https://app.example.com',
  credentials: true,
});
```

## 9. URL 生成

```javascript
// 在控制器中
const url1 = this.url('blog_detail', { id: 42 }, 'html'); // "/blog/42.html"
const url2 = this.url('/blog/:id', { id: 42, page: 2 }, 'html'); // "/blog/42.html?page=2"

// 在 EJS 模板中
// <a href="<%= url('blog_detail', { id: post.id }, 'html') %>">查看</a>
```

## 10. 关于注解路由

原生 JavaScript 目前没有内置类似 PHP DocBlock 注解或免编译装饰器。TPNode 坚持**零编译即改即跑**的设计原则，因此推荐使用显式路由文件 `route/app.js` 或 PATHINFO 自动解析，清晰直观且无构建心智负担。
