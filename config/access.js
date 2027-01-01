/**
 * 权限控制配置（参考 Typecho 用户组设计，适合博客与后台）
 *
 * 组名与权限规则：
 *   - '*'         表示拥有全部权限（作为查询规则时表示“只要已登录”）
 *   - 'post.*'    前缀通配，命中 post.add / post.edit / post.delete 等
 *   - 'post.edit.all'  配合 access.checkOwner(ownerId, msg, 'post.edit') 允许编辑他人文章
 */
export default {
  session: 'user',
  uid: 'uid',
  group: 'group',
  guest: 'guest',
  super: 'admin',

  // 角色权限映射（当 db 为 null 或表中查不到对应组时生效）
  groups: {
    guest: ['post.read'],
    subscriber: ['post.read', 'comment.add'],
    contributor: ['post.read', 'comment.add', 'post.add', 'post.edit'],
    editor: ['post.read', 'comment.*', 'post.*', 'category.*'],
    admin: ['*']
  },

  // 可选：用户组数据表名（不含前缀），包含字段 name / rights / allow_ip；数据库优先于上方 groups
  db: null,

  // 页面请求被拒绝时的跳转地址（AJAX/JSON 请求会直接返回 401/403 JSON）
  loginUrl: null,
  denyUrl: null,

  // CSRF 令牌配置
  token: false,
  tokenKey: '_token',
  tokenTtl: 7200,
  tokenOnce: true,

  // 全局 IP 黑白名单（支持精确 IP、192.168.* 通配、10.0.0.0/8 CIDR）
  ipAllow: [],
  ipDeny: [],

  // true 时拒绝访问直接抛出 HttpError（适合单元测试）
  throw: false
};
