---
id: quickstart
title: 5 分钟快速上手
sidebar_position: 2
---

## 环境要求

- **Node.js** `>= 18.0.0`（推荐 20 LTS 或 22 LTS）
- **npm** `>= 9.0.0`

## 安装与启动

```bash
# 1. 进入项目目录并安装依赖（仅 ejs 和 sql.js，极速安装）
cd tpnode
npm install

# 2. 初始化示例数据库（用户、资料、角色、文章）
npm run seed

# 3. 启动开发服务（带文件热重启）
npm run dev
```

打开浏览器访问：

- 前台首页：`http://127.0.0.1:3000/`
- 伪静态文章详情：`http://127.0.0.1:3000/blog/1.html`
- 模型关联 API：`http://127.0.0.1:3000/api/users`
- 后台多应用（单入口访问）：`http://127.0.0.1:3000/admin`

## 启动多入口示例

```bash
# 在另一个终端启动独立绑定 admin 应用的入口（监听 3001 端口）
npm run start:admin
```

访问 `http://127.0.0.1:3001/` 将直接进入 `admin` 应用。

## 运行自动化冒烟测试

```bash
npm test
```

## 写出你的第一个页面

在 `app/index/controller/Hello.js` 新建控制器：

```javascript
import { Controller } from '../../../framework/index.js';

export default class Hello extends Controller {
  async index() {
    const name = this.request.get('name', 'TPNode');
    return this.response.html(`<h1>你好，${name}！</h1>`);
  }

  async info() {
    return this.success('获取成功', { version: '1.0.0' });
  }
}
```

无需注册路由，直接访问即可（PATHINFO 自动解析）：

- `http://127.0.0.1:3000/hello/index?name=张三`
- `http://127.0.0.1:3000/hello/index.html`
- `http://127.0.0.1:3000/hello/info`
