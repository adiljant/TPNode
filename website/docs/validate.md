---
id: validate
title: 验证（Validate）
sidebar_position: 15
---

TPNode 的验证模块完整覆盖 ThinkPHP 手册的 8 个部分：**验证器、验证规则、错误信息、验证场景、验证分组、路由验证、内置规则、表单令牌**。

## 1. 验证器与快捷工厂

```javascript
// 定义验证器类：app/index/validate/UserValidate.js
import { Validate } from '../../../framework/index.js';

export class UserValidate extends Validate {
  constructor() {
    super();
    this.rule = {
      username: 'require|alphaDash|length:3,20',
      password: 'require|min:6',
      repassword: 'require|confirm:password',
      email: 'require|email',
      mobile: 'mobile',
      age: 'integer|between:1,120',
      role: 'in:admin,editor,guest',
      code: 'checkInviteCode',
    };
    this.message = {
      'username.require': '用户名不能为空',
      'username.length': '用户名长度需在 3-20 个字符之间',
      'repassword.confirm': '两次密码输入不一致',
      'email.email': '邮箱格式不正确',
      'mobile.mobile': '手机号格式不正确',
    };
    this.scene = {
      register: ['username', 'password', 'repassword', 'email'],
      login: ['username', 'password'],
    };
    this.groups = {
      contact: ['email', 'mobile'],
    };
  }

  checkInviteCode(value) {
    return value === 'TPNODE2027' ? true : '邀请码不正确';
  }
}

// 无需建类，使用 Validate.make() 快速校验
const v = Validate.make({ name: 'require|min:2' }, { 'name.require': '名称必填' });
if (!v.check(this.request.post())) {
  return this.error(v.getError(), 422);
}
```

## 2. 验证规则与全局自定义规则

```javascript
// 全局注册可复用规则
Validate.extend('even', (val) => Number(val) % 2 === 0 ? true : '必须是偶数');
```

## 3. 错误信息与批量验证

```javascript
const v = new UserValidate();
if (!v.batch(true).check(this.request.post(), 'register')) {
  return this.error('参数有误', 422, v.getErrors(), 422);
}
```

## 4. 验证场景与动态调整

```javascript
// 使用预定义场景
this.validate(this.request.post(), UserValidate, 'login');

// 动态场景：only / remove / append
const v = new UserValidate();
v.only(['username', 'password']).remove('password', 'min').append('username', 'max:16');
v.failException(true).check(data);
```

## 5. 验证分组

```javascript
const v = new UserValidate();
if (!v.checkGroup(this.request.post(), 'contact')) {
  return this.error(v.getError(), 422);
}
```

## 6. 路由验证

直接在路由定义上挂 `.validate(ValidateClass, scene, batch)`，控制器执行前自动校验，不通过直接返回 `422`：

```javascript
import { PostValidate } from '../validate/PostValidate.js';

export default function registerRoutes(Route) {
  Route.post('/api/posts', 'blog/createPost').validate(PostValidate, 'create');
}
```

## 7. 内置规则速查

| 规则 | 说明 |
| :--- | :--- |
| `require` / `requireIf:field,val` / `requireWith:field` | 必填 / 条件必填 |
| `email` / `mobile` / `url` / `ip` / `date` / `json` | 格式校验 |
| `number` / `integer` / `float` / `boolean` | 数据类型 |
| `alpha` / `alphaNum` / `alphaDash` / `chs` / `chsAlpha` / `chsAlphaNum` | 字符集 |
| `min:n` / `max:n` / `length:a,b` | 长度或数值范围 |
| `between:a,b` / `notBetween:a,b` / `in:a,b` / `notIn:a,b` | 区间与枚举 |
| `confirm:field` / `different:field` / `gt` / `egt` / `lt` / `elt` / `eq` | 字段比较 |
| `regex:pattern` | 自定义正则 |

## 8. 表单令牌（防 CSRF / 重复提交）

```javascript
import { Validate } from '../../../framework/index.js';

// 渲染表单时生成令牌
const token = await Validate.createToken(this.cache, '__token__', 3600);
// 模板中输出：<input type="hidden" name="__token__" value="<%= token %>" />

// 提交时一次性校验并销毁
const ok = await Validate.verifyToken(this.cache, this.request.post('__token__'), '__token__');
if (!ok) {
  return this.error('表单令牌无效或已过期，请刷新重试', 403);
}
```

## 验证码规则（`captcha`）

TPNode 内置了零依赖 SVG 图形验证码类 `Captcha`（`framework/Captcha.js`），无需安装 `canvas` 或 ImageMagick。

### 1. 生成验证码接口

```js
import { Controller, Captcha } from '#tpnode';

export default class Auth extends Controller {
  async captcha() {
    // 返回 { id, code, svg }，自动写入 cache 并默认 300 秒过期
    const { id, svg } = await Captcha.create(this.cache, { length: 4, width: 120, height: 40 });
    return this.success('ok', { id, svg });
  }
}
```

### 2. 在验证器中使用 `captcha` 规则

规则支持 `captcha`（默认读取 `data.captcha_id`）或 `captcha:字段名`（如 `captcha:cid`）：

```js
import { Validate } from '#tpnode';

export class LoginValidate extends Validate {
  rule = {
    username: 'require',
    password: 'require|min:6',
    code: 'require|captcha'          // 或 'require|captcha:cid'
  };
  message = {
    'code.require': '请输入验证码',
    'code.captcha': '验证码错误或已过期'
  };
}
```

因为验证码查询缓存是异步的，控制器里请调用 **`await this.validateAsync()`**（会自动注入 `this.cache`）：

```js
await this.validateAsync(this.request.post(), LoginValidate);
```

也可以单独调用：

```js
const ok = await Captcha.check(this.cache, captchaId, userInput);
// 或 Validate.verifyCaptcha(this.cache, captchaId, userInput)
```
