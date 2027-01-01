---
id: helpers
title: 助手函数速查
sidebar_position: 20
---

从 `framework/index.js` 直接导入使用的内置助手函数：

| 函数 | 说明 | 示例 |
| :--- | :--- | :--- |
| `env(key, default)` | 读取环境变量并自动转换布尔/数字/null | `env('PORT', 3000)` |
| `abort(status, msg)` | 抛出 HTTP 异常中断执行 | `abort(404, '页面不存在')` |
| `dump(...values)` | 格式化输出调试变量 | `dump(user, list)` |
| `deepMerge(target, ...sources)` | 对象深度合并 | `deepMerge(defaults, custom)` |
| `ucfirst(str)` | 首字母大写 | `ucfirst('user')` -> `'User'` |
| `snakeCase(str)` | 驼峰转下划线 | `snakeCase('userName')` -> `'user_name'` |
| `camelCase(str)` | 下划线转驼峰 | `camelCase('user_name')` -> `'userName'` |

控制器内可直接访问的常用门面与对象：

- `this.request`：请求对象（保留 `this.req` 别名）
- `this.response`：响应对象（保留 `this.res` 别名）
- `this.db`：多数据库管理器与查询构造器
- `this.cache`：缓存管理器（`memory` / `file` / `redis`）
- `this.session`：Session 会话管理
- `this.log`：日志管理器
- `this.lang(key, vars)`：多语言翻译
- `this.app.helpers`：用户全局公共函数（`app/common.js`）
- `this.app.ext`：用户自定义扩展（`extend/`）
