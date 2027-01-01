---
title: 博客实战教程（从零上手）
---

本章带你把 TPNode 最常用的功能串起来：**`#` 路径别名**、**路由默认后缀**、**EJS 布局与 `include`**、**`Access` 权限控制**、以及 **`this.success()` / `this.error()` 自动跳转**。

## 第一步：配置博客用户组

检查 `config/access.js`，默认已经内置了类似 Typecho 的角色：

- `guest`：`['post.read']`
- `contributor`：`['post.read', 'comment.add', 'post.add', 'post.edit']`
- `editor`：`['post.read', 'comment.*', 'post.*', 'category.*']`
- `admin`：`['*']`

如果想改为数据库管理，建好 `tp_usergroup` 表（见 **杂项 → 权限控制（Access）** 中的 SQL）后，把 `db: 'usergroup'` 打开即可。

## 第二步：编写公共头 `app/index/view/layout/head.ejs`

```ejs
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><%= typeof title !== 'undefined' ? title : '我的 TPNode 博客' %></title>
<link rel="stylesheet" href="/static/style.css">
```

在任意子页面或 `layout/main.ejs` 中引入：

```ejs
<%- include('/layout/head', { title: '发布文章' }) %>
```

## 第三步：定义路由（`app/index/route/app.js`）

```js
import { Access } from '#tpnode';

export default (Route) => {
  Route.get('/', 'Index/index');
  Route.get('/blog/:id', 'Blog/detail').name('blog_detail').pattern({ id: '\\d+' });

  // 需要登录且拥有 post.add 权限才能发布
  Route.post('/blog/save', 'Blog/save').middleware(Access.guard('post.add', '没有发文权限'));
};
```

## 第四步：控制器逻辑（`app/index/controller/Blog.js`）

```js
import { Controller } from '#tpnode';
import { Post } from '#model';
import { PostValidate } from '#app/index/validate/PostValidate.js';

export default class Blog extends Controller {
  async detail(id) {
    const post = await Post.find(id);
    if (!post) {
      return this.error('文章不存在', '/', null, 404, 3);
    }
    return this.display('blog/detail', { title: post.title, post });
  }

  async save() {
    const data = this.request.post();
    this.validate(data, PostValidate, 'create');

    const uid = await this.access.uid();
    const post = await Post.create({
      user_id: uid,
      title: data.title,
      content: data.content,
      status: 1
    });

    // 浏览器提交 -> 显示 Bootstrap 成功跳转页并跳到新文章
    // AJAX / fetch 提交 -> 自动返回 JSON { code: 0, msg, url }
    const target = this.url('blog_detail', { id: post.id }); // 自动带 .html 后缀
    return this.success('发布成功', target, 0, 2);
  }

  async edit(id) {
    const post = await Post.find(id);
    if (!post) return this.error('文章不存在', '/', null, 404);

    // 仅允许管理员、作者本人，或拥有 post.edit.all 权限的用户编辑
    await this.access.checkOwner(post.user_id, '只能编辑自己的文章', 'post.edit');

    return this.display('blog/edit', { title: '编辑文章', post });
  }
}
```

## 第五步：运行与验证

```bash
npm run seed   # 初始化示例数据
npm run dev    # 开发模式热重载启动
```

浏览器打开：
- 首页：`http://127.0.0.1:3000/`
- 文章详情：`http://127.0.0.1:3000/blog/1.html`
- 不存在的页面：自动展示内置 Bootstrap 404 页面
