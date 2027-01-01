---
id: controller
title: 控制器
sidebar_position: 11
---

TPNode 的控制器设计完整对齐 ThinkPHP 常用体系，包含 **基础控制器**、**空控制器**、**资源控制器** 和 **控制器中间件** 四大能力。

## 1. 基础控制器（`Controller`）

控制器文件位于 `app/<appName>/controller/<Name>.js`，类名首字母大写并默认导出。

### 生命周期钩子：`initialize()`

在任意 Action 执行前自动触发，支持 `async` 异步操作（例如读取当前用户、初始化公共模板变量等）：

```javascript
import { Controller } from '../../../framework/index.js';
import { PostValidate } from '../validate/PostValidate.js';

export default class User extends Controller {
  async initialize() {
    this.assign('siteName', this.app.config.app.name);
    // 如果在 initialize() 里已经返回了响应，框架会自动中断后续 Action 执行
    if (!this.request.header('x-demo-ok') && this.request.action === 'secret') {
      return this.error('无权访问', 403, null, 403);
    }
  }

  async index() {
    return this.layout('layout/main')
      .assign('title', '用户中心')
      .display('user/index');
  }

  async save() {
    const data = this.request.post();
    // 第四个参数传 true 可开启批量验证
    this.validate(data, PostValidate, 'create', false);
    return this.success('保存成功', data);
  }
}
```

### 常用内置方法

| 方法 | 说明 |
| :--- | :--- |
| `this.assign(name, value)` | 给视图模板赋值 |
| `this.layout(name)` | 设置布局文件（传 `false` 关闭布局） |
| `this.fetch(tpl, vars)` | 渲染模板并返回 HTML 字符串 |
| `this.display(tpl, vars)` | 渲染模板并直接输出 HTML 响应 |
| `this.json(data, status)` | 输出 JSON 响应 |
| `this.success(msg, data, code)` | 返回 `{ code: 0, msg, data }` |
| `this.error(msg, code, data, status)` | 返回 `{ code, msg, data }` |
| `this.redirect(url, status)` | HTTP 重定向（默认 302） |
| `this.validate(data, ValidateClass, scene, batch)` | 调用验证器，失败自动抛出 `422` 错误 |

### 空操作兜底：`emptyAction(actionName)`

当控制器存在、但请求的 Action 方法不存在时，框架会自动调用 `emptyAction(actionName)`：

```javascript
async emptyAction(name) {
  return this.error(`方法不存在: ${name}`, 404, null, 404);
}
```

## 2. 空控制器（`Error.js`）

当用户访问了一个不存在的控制器（例如 `/notfound/test`）时，框架会查找当前应用下的空控制器（默认 `Error.js`，可在 `config/route.js` 通过 `empty_controller` 修改）。

```javascript
// app/index/controller/Error.js
import { Controller } from '../../../framework/index.js';

export default class Error extends Controller {
  async index(ctrlName, actionName) {
    return this.response.code(404).json({
      code: 404,
      msg: `当前控制器不存在: ${ctrlName}`,
      action: actionName,
    });
  }
}
```

如果需要返回自定义 404 页面：

```javascript
async index(ctrlName) {
  return this.response.code(404).html(`<h1>404 - 未找到模块 ${ctrlName}</h1>`);
}
```

## 3. 资源控制器（`ResourceController`）

继承 `ResourceController` 并配合 `Route.resource()` 使用，一次注册即可获得标准 7 个 RESTful 操作。

### 注册资源路由（`app/index/route/app.js`）

```javascript
export default function registerRoutes(Route) {
  Route.resource('articles', 'article');
}
```

### 编写资源控制器（`app/index/controller/Article.js`）

```javascript
import { ResourceController } from '../../../framework/index.js';

export default class Article extends ResourceController {
  // GET /articles
  async index() {
    return this.success('列表', []);
  }

  // GET /articles/create
  async create() {
    return this.display('article/create');
  }

  // POST /articles
  async save() {
    return this.success('创建成功', this.request.post());
  }

  // GET /articles/:id
  async read() {
    return this.success('详情', { id: Number(this.request.route('id')) });
  }

  // GET /articles/:id/edit
  async edit() {
    return this.display('article/edit', { id: Number(this.request.route('id')) });
  }

  // PUT /articles/:id
  async update() {
    return this.success('更新成功', { id: Number(this.request.route('id')), body: this.request.post() });
  }

  // DELETE /articles/:id
  async delete() {
    return this.success('删除成功', { id: Number(this.request.route('id')) });
  }
}
```

## 4. 控制器中间件

支持在控制器类中通过 `static middleware = [...]` 声明控制器级中间件，并支持 **`only`** 和 **`except`** 精确过滤。

执行顺序：**全局中间件 → 路由/分组中间件 → 控制器中间件 → `initialize()` → Action 方法**。

```javascript
import { Controller } from '../../../framework/index.js';
import { LogMiddleware } from '../../common/middleware/LogMiddleware.js';
import { AuthMiddleware } from '../../common/middleware/AuthMiddleware.js';

export default class AdminUser extends Controller {
  static middleware = [
    // 对当前控制器所有方法生效
    LogMiddleware,
    // 除了 login 方法外都校验登录
    { handler: AuthMiddleware, except: ['login'] },
    // 仅对 save 和 delete 生效
    { handler: AuditMiddleware, only: ['save', 'delete'] },
  ];

  async login() {
    return this.success('登录页');
  }

  async save() {
    return this.success('保存成功');
  }
}
```

## 成功/失败提示与跳转页（自动识别 JSON）

`this.success()` 和 `this.error()` 会自动判断请求类型：

- **AJAX / API / `Accept: application/json` / `/api/*`**：返回标准 JSON `{ code, msg, data, url }`。
- **浏览器普通访问（`Accept: text/html`）**：自动渲染内置 Bootstrap 5 风格的 `framework/view/jump.ejs`（带图标、倒计时数字、进度条与跳转按钮，零外部 CDN 依赖）。

```js
// API 场景（返回 JSON）
return this.success('发布成功', post.toJSON());
return this.error('参数错误', 400);

// 浏览器表单提交场景（渲染 Bootstrap 跳转页，2 秒后跳到 /blog）
return this.success('发布成功', '/blog', 0, 2);
return this.error('请先登录', '/login', null, 401, 3);

// 显式强制渲染跳转模板
return this.jump({ type: 'success', msg: '已保存', url: '/admin', wait: 2 });
```

### 自定义跳转模板

在 `config/app.js` 中指定自定义 EJS 文件（相对项目根目录）：

```js
export default {
  dispatch_success_tmpl: 'app/index/view/common/jump.ejs',
  dispatch_error_tmpl: 'app/index/view/common/jump.ejs'
};
```

## URL 生成（默认继承后缀）

`this.url()` 会自动读取 `config/route.js` 里的 `url_html_suffix`（数组取第一个，如 `html`）：

```js
this.url('/blog/:id', { id: 42, page: 2 });        // -> /blog/42.html?page=2
this.url('/blog/:id', { id: 42, page: 2 }, false); // -> /blog/42?page=2（显式禁用）
this.url('/blog/:id', { id: 42 }, 'xml');          // -> /blog/42.xml（自定义后缀）
this.url('/');                                     // -> /
```
