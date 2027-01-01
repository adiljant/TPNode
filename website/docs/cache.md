---
id: cache
title: 缓存系统
sidebar_position: 16
---

TPNode 提供统一的 `CacheManager` 门面，支持 **memory（内存）**、**file（文件）**、**redis** 三种驱动，随时在 `config/cache.js` 切换。

## 1. 基础读写

```javascript
// 写入缓存（TTL 单位：秒；0 表示永不过期）
await this.cache.set('site_name', 'TPNode 博客', 3600);

// 读取缓存（带默认值）
const name = await this.cache.get('site_name', '默认站点');

// 判断是否存在
const exists = await this.cache.has('site_name');

// 删除与清空
await this.cache.delete('site_name');
await this.cache.clear();
```

## 2. `remember()` 缓存穿透快捷写法

```javascript
const hotPosts = await this.cache.remember('home_posts', async () => {
  const list = await Post.with(['user']).order('id', 'desc').limit(10).select();
  return list.map((p) => p.toJSON());
}, 60);
```

## 3. 指定其他缓存驱动

```javascript
// 默认走 config/cache.js 中的 default，也可以临时切到内存或 Redis
await this.cache.store('memory').set('tmp_key', 123, 30);
```

使用 Redis 时按需安装驱动：

```bash
npm install ioredis
```
