---
id: model-and-relations
title: 模型与关联 ORM
sidebar_position: 14
---

TPNode 的 `Model` 完整对齐 ThinkPHP 常用特性：**模型字段、只读字段、JSON 字段、类型转换、字段映射、获取器/修改器、查询范围、搜索器、数据集、自动时间戳、软删除与恢复、模型输出控制、模型事件、关联预载入与关联统计**。

## 1. 定义模型与字段规则

```javascript
// app/common/model/User.js
import { Model } from '../../../framework/index.js';
import { Profile } from './Profile.js';
import { Post } from './Post.js';
import { Role } from './Role.js';

export class User extends Model {
  static table = 'tp_user';
  static pk = 'id';
  static autoWriteTimestamp = true;
  static readonly = ['username'];        // 更新时忽略只读字段
  static json = ['settings'];            // 自动 JSON 序列化/反序列化
  static type = { status: 'integer' };   // 自动类型转换
  static mapping = { account: 'username' }; // 字段别名映射
  static hidden = ['password'];          // toJSON() 默认隐藏
  static append = ['status_text'];       // 追加虚拟属性

  // 一对一
  profile() { return this.hasOne(Profile, 'user_id', 'id'); }
  // 一对多
  posts() { return this.hasMany(Post, 'user_id', 'id'); }
  // 多对多
  roles() { return this.belongsToMany(Role, 'tp_user_role', 'role_id', 'user_id'); }

  // 获取器
  getStatusTextAttr(val, data) {
    return data.status === 1 ? '正常' : '禁用';
  }

  // 修改器
  setUsernameAttr(val) {
    return String(val).trim().toLowerCase();
  }

  // 查询范围
  scopeActive(query) {
    query.where('status', 1);
  }

  // 搜索器
  searchUsernameAttr(query, value) {
    query.whereLike('username', `%${value}%`);
  }

  // 模型事件
  static async onBeforeInsert(user) {
    // 写入前处理
  }
}
```

## 2. 新增、更新、软删除与恢复

```javascript
// 新增
const post = await Post.create({
  user_id: 1,
  title: 'TPNode 模型示例',
  content: '自动写入 create_time 与 update_time',
  status: 1,
});

// 批量条件更新
await Post.update({ status: 1 }, { user_id: 1 });

// 实例保存
post.title = '更新后的标题';
await post.save();

// 软删除（写入 delete_time）
await post.delete();

// 仅查回收站 / 包含已删除
const trashed = await Post.onlyTrashed().select();
const all     = await Post.withTrashed().select();

// 恢复软删除
await post.restore();

// 物理真删除 / 按 ID 批量销毁
await post.delete(true);
await Post.destroy([10, 11], true);
```

## 3. 查询范围、搜索器与数据集

```javascript
// 查询范围
const activeUsers = await User.scope('active').select();

// 搜索器
const searched = await User.withSearch(['username'], { username: 'ali' }).select();

// 数据集 ModelCollection（兼容所有原生数组方法，且支持批量输出控制）
activeUsers.hidden(['create_time', 'update_time']).append(['status_text']);
if (!activeUsers.isEmpty()) {
  return this.json(activeUsers.toJSON());
}
```

## 4. 关联预载入、关联统计与远程关联

```javascript
// 预载入多个关联（解决 N+1）
const users = await User.with(['profile', 'posts', 'roles']).select();

// 关联统计（自动附加 posts_count）
const withCounts = await User.withCount(['posts']).select();
console.log(withCounts[0].posts_count);

// 远程一对多 / 远程一对一
// hasManyThrough(RelatedModel, ThroughModel, foreignKey, throughKey, localKey)
// hasOneThrough(RelatedModel, ThroughModel, foreignKey, throughKey, localKey)
```
