---
id: session-lang-upload
title: Session、Cookie、多语言与上传
sidebar_position: 18
---

TPNode 内置完整的 **Session、Cookie、多语言（i18n）、文件上传**（零第三方依赖原生解析 `multipart/form-data`），配合 `Cache` 即可覆盖 ThinkPHP 杂项章节全部日常能力。

## 1. Cache 补充方法

除了 `get` / `set` / `has` / `delete` / `clear` / `remember`，还支持：

```javascript
// 取出并删除
const val = await this.cache.pull('once_key', null);

// 自增 / 自减
const views = await this.cache.inc('article_1_views', 1);
await this.cache.dec('stock_100', 1);
```

## 2. Session

底层复用框架 `Cache` 驱动（`memory` / `file` / `redis`），配置文件 `config/session.js`：

```javascript
// 写入
await this.session.set('user_id', 1001);

// 读取
const uid = await this.session.get('user_id', 0);

// 存在性判断
const loggedIn = await this.session.has('user_id');

// 取出并删除（适合一次性 Flash 提示）
const msg = await this.session.pull('flash_msg');

// 删除 / 清空 / 销毁会话并清除 Cookie
await this.session.delete('user_id');
await this.session.clear();
await this.session.destroy();
```

## 3. Cookie

```javascript
// 读取
const theme = this.request.cookie('theme', 'light');

// 写入
this.response.cookie('theme', 'dark', {
  maxAge: 86400 * 7,
  httpOnly: true,
  sameSite: 'Lax',
});

// 清除
this.response.clearCookie('theme');
```

## 4. 多语言（i18n）

语言包放在 `app/lang/`（如 `zh-cn.js`、`en-us.js`），框架自动按以下优先级识别：
1. URL 参数 `?lang=en-us`
2. Cookie `TPNODE_LANG`
3. 请求头 `Accept-Language`
4. 默认配置 `config/lang.js` 的 `default_lang`

```javascript
// app/lang/zh-cn.js
export default { welcome: '欢迎使用 {name}' };

// app/lang/en-us.js
export default { welcome: 'Welcome to {name}' };
```

在控制器中使用：

```javascript
const text = this.lang('welcome', { name: 'TPNode' });
```

## 5. 文件上传（零依赖）

TPNode 原生解析 `multipart/form-data`，无需安装 `multer` 或 `formidable`：

```javascript
async upload() {
  const file = this.request.file('avatar');
  if (!file) {
    return this.error('请选择文件', 400);
  }

  // 安全检查
  if (!['png', 'jpg', 'jpeg', 'gif'].includes(file.ext)) {
    return this.error('不支持的文件类型', 400);
  }
  if (file.size > 2 * 1024 * 1024) {
    return this.error('文件不能超过 2MB', 400);
  }

  // 保存到指定目录
  const savedPath = file.move('public/static/uploads', `${Date.now()}.${file.ext}`);
  return this.success('上传成功', {
    originalName: file.originalName,
    size: file.size,
    note: this.request.post('note', ''),
    savedPath,
  });
}
```
