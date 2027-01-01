---
id: upgrade-and-extend
title: 升级框架、公共模块与自定义扩展
sidebar_position: 5
---

这是 TPNode 的重点设计：**升级框架内核永远不会覆盖你的自定义扩展、公共函数和公共模块**。

## 1. 框架升级方式

只需要替换 `framework/` 目录（或更新依赖包），以下目录**完全不受影响**：
- `config/`（配置）
- `extend/`（自定义扩展类/工具）
- `app/common.js`（全局公共函数）
- `app/common/`（跨应用公共模块）
- `app/<你的应用>/`（业务代码）
- `public/`（入口与静态资源）

## 2. 全局公共函数（`app/common.js`）

放在 `app/common.js` 里的导出函数，框架启动时会自动挂载到：
- 控制器：`this.app.helpers.xxx()`
- 视图模板（EJS）：`fn.xxx()`
- 全局对象：`globalThis.tp.fn.xxx()`

```javascript
// app/common.js
export function formatMoney(amount, symbol = '¥') {
  return `${symbol}${Number(amount || 0).toFixed(2)}`;
}

export function maskMobile(mobile = '') {
  return String(mobile).replace(/(\d{3})\d{4}(\d{4})/, '$1****$2');
}
```

### 在控制器中使用

```javascript
const price = this.app.helpers.formatMoney(128.5); // "¥128.50"
const phone = this.app.helpers.maskMobile('13812345678'); // "138****5678"
```

### 在 EJS 模板中使用

```html
<span>价格：<%= fn.formatMoney(product.price) %></span>
<span>手机：<%= fn.maskMobile(user.mobile) %></span>
```

## 3. 自定义扩展（`extend/`）

在 `extend/` 目录放入任意 `.js` 文件，框架启动时会按文件名自动挂载到 `this.app.ext.<文件名>`：

```javascript
// extend/CryptoHelper.js
import crypto from 'node:crypto';

export default {
  md5(str) {
    return crypto.createHash('md5').update(String(str)).digest('hex');
  },
  uuid() {
    return crypto.randomUUID();
  },
};
```

在任意控制器或服务中调用：

```javascript
const hash = this.app.ext.CryptoHelper.md5('123456');
const id = this.app.ext.CryptoHelper.uuid();
```

## 4. 公共模块（`app/common/`）

跨多个应用（如 `index`、`admin`、`api`）共用的模型、服务、中间件、验证器统一放到 `app/common/`：

```javascript
// app/admin/controller/User.js
import { Controller } from '../../../framework/index.js';
import { User } from '../../common/model/User.js';
import { AuthService } from '../../common/service/AuthService.js';

export default class UserController extends Controller {
  async index() {
    const users = await User.with(['roles']).select();
    return this.json(users.filter((u) => AuthService.isAdmin(u)));
  }
}
```
