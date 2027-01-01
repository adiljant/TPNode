---
title: 视图与模板（EJS）
---

TPNode 默认使用 **EJS** 作为模板引擎：语法简单、可直接粘贴现成 HTML / Bootstrap 主题，零编译开销。

模板文件默认放在每个应用的 `view/` 目录下，例如：

```text
app/index/view/
├── layout/
│   ├── main.ejs     # 主布局
│   ├── head.ejs     # 公共 <head>
│   └── footer.ejs   # 公共页脚
├── index/
│   └── index.ejs    # IndexController.index()
└── blog/
    └── detail.ejs   # BlogController.detail()
```

## 1. EJS 常用标签（新手必看）

| 标签 | 含义 | 示例 |
| --- | --- | --- |
| `<%= expr %>` | **转义输出**（防 XSS，最常用） | `<%= post.title %>` |
| `<%- expr %>` | **原样输出 HTML**（引入子模板、输出富文本） | `<%- include('/layout/head') %>` |
| `<% code %>` | 执行 JS 逻辑（条件、循环） | `<% if (user) { %> ... <% } %>` |
| `<%# note %>` | 模板注释（不会输出到浏览器） | `<%# 这是注释 %>` |

## 2. 在控制器里渲染视图

```js
import { Controller } from '#tpnode';
import { Post } from '#model';

export default class Blog extends Controller {
  async detail(id) {
    const post = await Post.find(id);
    if (!post) {
      return this.error('文章不存在', '/', null, 404);
    }

    // 方式一：assign + display
    this.assign('title', post.title);
    this.assign('post', post);
    return this.display('blog/detail');

    // 方式二：直接传变量对象
    // return this.display('blog/detail', { title: post.title, post });
  }
}
```

## 3. 引入公共子模板（如 `head.ejs`）

`View.js` 同时配置了 `filename` 与 `root`（指向 `app/<当前应用>/view`），因此支持**相对路径**和**以 `/` 开头的视图根路径**两种写法：

```ejs
<%# 写法一：相对当前模板目录 %>
<%- include('../layout/head') %>

<%# 写法二：以 app/<应用>/view 为根，不用数 ../（推荐） %>
<%- include('/layout/head', { title: post.title + ' - 我的博客' }) %>
```

> 一定要用 **`<%- include(...) %>`**，如果误写成 `<%=`，HTML 标签会被转义成普通文字显示在页面上。

### `app/index/view/layout/head.ejs` 示例

```ejs
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><%= typeof title !== 'undefined' ? title : '我的博客' %></title>
<link rel="stylesheet" href="/static/style.css">
```

用 `typeof title !== 'undefined'` 兜底，能避免个别页面忘记传 `title` 时报错。

## 4. 使用布局（Layout）

### 全局开启布局

在 `config/view.js` 中配置：

```js
export default {
  view_suffix: '.ejs',
  tpl_cache: false,
  layout: 'layout/main'
};
```

### 单个控制器或方法动态开关

```js
this.layout('layout/main'); // 使用指定布局
this.layout(false);         // 当前页面关闭布局（如独立登录页）
```

### `layout/main.ejs` 示例

```ejs
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <%- include('/layout/head') %>
</head>
<body>
  <main>
    <%- body %>
  </main>
  <%- include('/layout/footer') %>
</body>
</html>
```

## 5. 模板内置变量与助手

所有模板中都可以直接使用：

- `url(nameOrPath, params, suffix)`：生成链接，**自动继承 `config/route.js` 的 `url_html_suffix`**（传 `false` 可禁用后缀）
  ```ejs
  <a href="<%= url('/blog/:id', { id: post.id }) %>"><%= post.title %></a>
  <!-- 输出: /blog/1.html -->
  <a href="<%= url('/api/posts', {}, false) %>">JSON 接口</a>
  <!-- 输出: /api/posts -->
  ```
- `lang(key, vars)`：多语言翻译
- `fn`：`app/common.js` 里导出的自定义公共函数
- `config`：系统配置对象

## 6. 条件与循环示例

```ejs
<% if (posts.length === 0) { %>
  <p>暂时还没有文章。</p>
<% } else { %>
  <ul>
    <% for (const post of posts) { %>
      <li>
        <a href="<%= url('/blog/:id', { id: post.id }) %>"><%= post.title %></a>
      </li>
    <% } %>
  </ul>
<% } %>
```
