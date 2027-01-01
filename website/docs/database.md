---
id: database
title: 数据库与查询构造器
sidebar_position: 13
---

TPNode 的数据库模块完整覆盖 ThinkPHP 常用的查询与工程特性：**多库连接、分布式读写分离、查询表达式、全套链式操作、聚合查询、分页查询、时间查询、子查询、原生查询、查询事件、获取器、事务操作**。

## 1. 连接数据库与分布式读写分离

```javascript
// config/database.js
export default {
  default: 'sqlite',
  connections: {
    sqlite: {
      type: 'sqlite',
      database: 'runtime/tpnode.sqlite',
      prefix: 'tp_',
    },
    mysql: {
      type: 'mysql',
      // 开启分布式读写分离（deploy: 1 + rw_separate: true）
      deploy: 1,
      rw_separate: true,
      write: [{ host: '10.0.0.1', user: 'root', password: 'pwd', database: 'tpnode' }],
      read: [
        { host: '10.0.0.2', user: 'reader', password: 'pwd', database: 'tpnode' },
        { host: '10.0.0.3', user: 'reader', password: 'pwd', database: 'tpnode' },
      ],
      prefix: 'tp_',
    },
    postgres: {
      type: 'postgres',
      host: '127.0.0.1',
      port: 5432,
      user: 'postgres',
      password: 'pwd',
      database: 'tpnode',
      prefix: 'tp_',
    },
  },
};
```

切换连接：

```javascript
const rows = await this.db.connect('mysql').name('order').limit(20).select();
```

## 2. 增删改查（CRUD）

```javascript
// 单条 / 多条 / 单字段 / 列映射
const user = await this.db.name('user').where('id', 1).find();
const list = await this.db.name('post').where('status', 1).select();
const name = await this.db.name('user').where('id', 1).value('username');
const map  = await this.db.name('user').column('username', 'id'); // { 1: 'alice', 2: 'bob' }

// 添加单条 / 获取 ID / 批量添加
const id = await this.db.name('post').insertGetId({ user_id: 1, title: '新文章', content: '内容', status: 1 });
await this.db.name('post').insertAll([
  { user_id: 1, title: 'A', content: '...', status: 1 },
  { user_id: 1, title: 'B', content: '...', status: 1 },
]);

// 更新 / 自增 / 自减
await this.db.name('post').where('id', id).update({ title: '已修改' });
await this.db.name('post').where('id', id).inc('status', 1);
await this.db.name('post').where('id', id).dec('status', 1);

// 删除
await this.db.name('post').where('id', id).delete();
```

## 3. 查询表达式与时间查询

```javascript
const rows = await this.db.name('post')
  .where('status', '=', 1)
  .where('id', '>', 0)
  .whereLike('title', '%TPNode%')
  .whereIn('user_id', [1, 2])
  .whereNotIn('id', [999])
  .whereBetween('id', [1, 100])
  .whereNull('delete_time')
  .whereOr('status', 2)
  .select();

// 时间查询（支持 today / yesterday / week / month / year / between / > / <）
const todayPosts = await this.db.name('post').whereTime('create_time', 'today').select();
const rangePosts = await this.db.name('post').whereTime('create_time', 'between', ['2026-01-01', '2027-12-31']).select();
```

## 4. 链式操作速查

```javascript
const result = await this.db.name('post')
  .alias('p')
  .field(['p.id', 'p.title', 'u.username'])
  .leftJoin('tp_user u', 'u.id = p.user_id')
  .where('p.status', 1)
  .distinct()
  .group('p.id')
  .having('p.id >= 1')
  .order('p.id', 'desc')
  .page(1, 10)
  .comment('home_list')
  .cache('home_list_key', 60) // 自动使用框架 Cache 缓存查询结果
  .select();
```

调试与高级选项：

```javascript
// 只返回生成的 SQL 与参数，不实际执行
const sqlInfo = await this.db.name('post').where('status', 1).fetchSql().select();
// => { sql: "SELECT * FROM tp_post WHERE status = ?", params: [1] }

// 查询为空时自动抛出 404 HttpError
const mustExist = await this.db.name('post').where('id', 9999).failException().find();

// 获取最近执行的 SQL 与当前查询参数
console.log(this.db.getLastSql());
const opts = this.db.name('post').where('status', 1).getOptions();
```

其他已支持的链式方法：`table()`、`union()` / `unionAll()`、`lock()`、`force()`、`partition()`、`strict()`、`replace()`、`extra()`、`duplicate()`、`sequence()`、`cacheAlways()`。

## 5. 聚合查询与分页

```javascript
const total = await this.db.name('post').count();
const sumId = await this.db.name('post').sum('id');
const avgId = await this.db.name('post').avg('id');
const maxId = await this.db.name('post').max('id');
const minId = await this.db.name('post').min('id');

// 分页查询
const paged = await this.db.name('post').order('id', 'desc').paginate(10, 1);
// => { data: [...], total, per_page: 10, current_page: 1, last_page }
```

## 6. 子查询与原生查询

```javascript
// 构建子查询 SQL
const subSql = this.db.name('user').field('id').where('status', 1).buildSql(true);

// 原生查询 / 执行
const rows = await this.db.query('SELECT * FROM tp_post WHERE status = ?', [1]);
await this.db.execute('UPDATE tp_post SET status = ? WHERE id = ?', [1, 1]);
```

## 7. 获取器、查询事件与 SQL 监听

```javascript
// 查询获取器 withAttr()
const users = await this.db.name('user')
  .withAttr('username', (val) => String(val).toUpperCase())
  .select();

// 监听所有 SQL 执行与耗时
this.db.listen((sql, params, durationMs) => {
  console.log(`[SQL ${durationMs}ms]`, sql, params);
});

// 注册查询事件（before_select / before_find / after_insert / after_update / after_delete）
this.db.event('after_insert', ({ table, data }) => {
  console.log(`写入表 ${table}:`, data);
});
```

## 8. 事务操作

```javascript
// 自动事务（推荐，异常自动回滚）
await this.db.transaction(async (conn) => {
  await conn.name('user').where('id', 1).update({ status: 1 });
  await conn.name('post').insert({ user_id: 1, title: '事务测试', content: 'ok', status: 1 });
});

// 手动事务
await this.db.startTrans();
try {
  await this.db.name('post').where('id', 1).update({ title: '手动事务' });
  await this.db.commit();
} catch (err) {
  await this.db.rollback();
  throw err;
}
```
