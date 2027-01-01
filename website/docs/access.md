---
title: 权限控制（Access）
---

TPNode 内置的 `Access` 权限模块参考了 **Typecho (`Typecho_Access`)** 与 FastPHP 2.x 的设计思路，专为博客、CMS 和轻量后台设计。

与 PHP 单请求生命周期不同，Node.js 是单进程异步并发模型，因此 TPNode **按请求自动实例化** `Access`，挂载在：

- `ctx.access`（中间件 / 路由闭包）
- `req.access`
- `this.access`（控制器）

避免多用户并发时共享单例导致登录态串号。

## 配置

编辑 `config/access.js`（系统默认已内置博客常见用户组）：

```js
export default {
  session: 'user',
  uid: 'uid',
  group: 'group',
  guest: 'guest',
  super: 'admin',

  // 角色权限映射（数据库表为空或查不到时使用）
  groups: {
    guest: ['post.read'],
    subscriber: ['post.read', 'comment.add'],
    contributor: ['post.read', 'comment.add', 'post.add', 'post.edit'],
    editor: ['post.read', 'comment.*', 'post.*', 'category.*'],
    admin: ['*']
  },

  // 可选：用户组数据表名（不含前缀），字段：name / rights / allow_ip
  db: null,

  // 页面请求被拒绝时的跳转地址（AJAX/JSON 请求会直接返回 401/403 JSON）
  loginUrl: null,
  denyUrl: null,

  // CSRF 令牌
  token: false,
  tokenKey: '_token',
  tokenTtl: 7200,
  tokenOnce: true,

  // IP 黑白名单（支持精确 IP、192.168.* 通配、10.0.0.0/8 CIDR）
  ipAllow: [],
  ipDeny: [],

  // true 时拒绝访问直接抛出 HttpError（适合单元测试）
  throw: false
};
```

> 权限来源支持“配置数组 + 数据库用户组表”共存，当 `db` 配置了表名且能查到记录时，**数据库优先**。

## 登录态管理

```js
// 登录：自动重建 Session ID，防会话固定攻击
await this.access.login({ uid: 1, name: 'admin', group: 'admin' });

// 退出：销毁服务端 Session 并清理 Cookie
await this.access.logout();

// 读取状态
const isLogin = await this.access.isLogin();
const user = await this.access.user();
const uid = await this.access.uid();
const group = await this.access.group();
```

## 权限判断与检查

支持以下规则语法：

- `post.add`：精确权限
- `post.*`：授权项前缀通配（命中 `post.add` / `post.edit`）
- `*`：作为查询规则表示“只要已登录就行”
- `post.edit|post.delete`：满足其一
- `post.edit&comment.manage`：同时满足
- `['post.edit', 'post.delete']`：数组（满足其一）

> 安全设计：禁止反向通配匹配。用户仅拥有 `post.add` 时，`can('post.*')` 会返回 `false`，防止窄权限通过宽检查。

```js
// 不抛异常，适合模板或分支判断
if (await this.access.can('post.edit')) {
  // ...
}

// 失败直接拒绝（401 未登录 / 403 无权限）
await this.access.checkLogin('请先登录');
await this.access.check('post.add', '没有发文权限');

// 资源归属检查：超级组放行；否则必须是本人，或拥有 post.edit.all 权限
await this.access.checkOwner(post.user_id, '只能编辑自己的文章', 'post.edit');

// 请求方法检查（支持表单 _method 覆盖）
this.access.checkMethod(['POST', 'PUT']);
```

## 路由与控制器中间件

```js
import { Access } from '../../../framework/index.js';

// 路由级保护
Route.post('/posts', 'Blog/save').middleware(Access.guard('post.add'));
Route.get('/profile', 'User/profile').middleware(Access.requireLogin());

// 控制器级保护
export default class AdminPostController extends Controller {
  static middleware = [
    Access.requireLogin(),
    { handler: Access.guard('post.*'), except: ['index'] }
  ];
}
```

## CSRF 表单令牌

在 `config/access.js` 中设置 `token: true` 启用校验：

```js
// 生成隐藏域（在模板里输出）
const hiddenInput = await this.access.tokenField('post_save');

// 校验（默认一次性，支持表单字段 _token 或请求头 X-CSRF-Token / X-Token）
await this.access.checkToken('post_save');
```

## IP 黑白名单

支持精确 IPv4、通配网段（`192.168.*`）和 CIDR（`10.0.0.0/8`），并自动合并数据库用户组表的 `allow_ip` 字段（逗号分隔）：

```js
await this.access.checkIp('后台仅允许内网访问');
```

## 开放重定向防护

当页面请求触发 401/403 并配置了 `loginUrl` / `denyUrl` 时，框架会通过 `safeRedirect()` 校验目标地址，拦截 `//evil.com`、`javascript:` 等非法跳转并安全回落到 `/`。

## 数据库建表 SQL（可选，数据库优先）

当在 `config/access.js` 中配置 `db: 'usergroup'`（不含表前缀，默认前缀 `tp_`）时，`Access` 会从 `tp_usergroup` 表读取当前用户组的 `name`、`rights` 和 `allow_ip` 字段，并**优先于**配置文件里的 `groups` 与 `ipAllow`。

### 字段说明

| 字段 | 用途 | 对应 `Access` 逻辑 |
| --- | --- | --- |
| `name` | 用户组唯一标识（如 `admin`、`editor`） | `_fetchGroupFromDb(group)` 按 `where('name', group)` 查询 |
| `rights` | 权限列表，逗号或空格分隔（如 `post.read,post.add,post.edit` 或 `*`） | `rights()` 自动按 `[,|\s]+` 拆分 |
| `allow_ip` | 可选，组级允许的 IP 列表，逗号分隔（支持精确 IP、`192.168.*`、`10.0.0.0/8`） | `checkIp()` 自动合并到白名单 |

### SQLite

```sql
CREATE TABLE IF NOT EXISTS tp_usergroup (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name VARCHAR(50) NOT NULL UNIQUE,
  label VARCHAR(100) NOT NULL DEFAULT '',
  rights TEXT NOT NULL DEFAULT '',
  allow_ip VARCHAR(500) NOT NULL DEFAULT '',
  description VARCHAR(255) NOT NULL DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 默认博客用户组（与 config/access.js 一致）
INSERT INTO tp_usergroup (name, label, rights, allow_ip, description) VALUES
  ('guest',       '访客',     'post.read',                                  '', '未登录用户'),
  ('subscriber',  '关注者',   'post.read,comment.add',                      '', '可阅读文章与发表评论'),
  ('contributor', '贡献者',   'post.read,comment.add,post.add,post.edit',   '', '可发文和编辑自己的文章'),
  ('editor',      '编辑',     'post.read,comment.*,post.*,category.*',      '', '可管理所有文章、评论与分类'),
  ('admin',       '管理员',   '*',                                          '', '拥有全部权限');
```

### MySQL

```sql
CREATE TABLE IF NOT EXISTS `tp_usergroup` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(50) NOT NULL COMMENT '用户组标识，如 admin / editor',
  `label` VARCHAR(100) NOT NULL DEFAULT '' COMMENT '显示名称',
  `rights` TEXT NOT NULL COMMENT '权限列表，逗号或空格分隔，支持 post.* 与 *',
  `allow_ip` VARCHAR(500) NOT NULL DEFAULT '' COMMENT '允许访问的 IP，逗号分隔，支持通配与 CIDR',
  `description` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '备注说明',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户组与权限表';

INSERT INTO `tp_usergroup` (`name`, `label`, `rights`, `allow_ip`, `description`) VALUES
  ('guest',       '访客',   'post.read',                                '', '未登录用户'),
  ('subscriber',  '关注者', 'post.read,comment.add',                    '', '可阅读文章与发表评论'),
  ('contributor', '贡献者', 'post.read,comment.add,post.add,post.edit', '', '可发文和编辑自己的文章'),
  ('editor',      '编辑',   'post.read,comment.*,post.*,category.*',    '', '可管理所有文章、评论与分类'),
  ('admin',       '管理员', '*',                                        '', '拥有全部权限');
```

### PostgreSQL

```sql
CREATE TABLE IF NOT EXISTS tp_usergroup (
  id SERIAL PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE,
  label VARCHAR(100) NOT NULL DEFAULT '',
  rights TEXT NOT NULL DEFAULT '',
  allow_ip VARCHAR(500) NOT NULL DEFAULT '',
  description VARCHAR(255) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO tp_usergroup (name, label, rights, allow_ip, description) VALUES
  ('guest',       '访客',   'post.read',                                '', '未登录用户'),
  ('subscriber',  '关注者', 'post.read,comment.add',                    '', '可阅读文章与发表评论'),
  ('contributor', '贡献者', 'post.read,comment.add,post.add,post.edit', '', '可发文和编辑自己的文章'),
  ('editor',      '编辑',   'post.read,comment.*,post.*,category.*',    '', '可管理所有文章、评论与分类'),
  ('admin',       '管理员', '*',                                        '', '拥有全部权限')
ON CONFLICT (name) DO NOTHING;
```

### 配套用户表字段建议

登录时传给 `this.access.login(user)` 的对象默认读取 `uid` 和 `group` 字段（可在 `config/access.js` 中修改）。如果博客需要新建用户表，至少包含这两个字段或对应别名：

```sql
CREATE TABLE IF NOT EXISTS tp_users (
  uid INTEGER PRIMARY KEY AUTOINCREMENT,
  username VARCHAR(60) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  nickname VARCHAR(60) NOT NULL DEFAULT '',
  email VARCHAR(120) NOT NULL DEFAULT '',
  `group` VARCHAR(50) NOT NULL DEFAULT 'subscriber',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

> 说明：`group` 在 SQL 中是保留字，MySQL / SQLite 请用反引号 `` `group` ``，PostgreSQL 请用双引号 `"group"`；也可以把 `config/access.js` 里的 `group` 配置改成 `group_name`，避免使用保留字。

### 开启数据库模式

在 `config/access.js` 中将 `db` 改为 `'usergroup'` 即可生效（无需修改业务代码）：

```js
export default {
  db: 'usergroup',
  // ...
};
```
