---
title: 路径别名（# Imports）
---

在多层目录（例如 `app/index/controller/Blog.js`）里写 `import { Post } from '../../common/model/Post.js'` 很容易数错 `../`。

TPNode 使用 **Node.js 原生 `package.json` Subpath Imports（`#` 别名）**，零依赖、零编译，无论文件嵌套多深，导入路径永远固定。

## 预设别名表

定义在根目录 `package.json` 的 `"imports"` 字段中（并同步配置了 `jsconfig.json` 供 VS Code 跳转和补全）：

| 别名 | 实际指向 | 常见用法 |
| --- | --- | --- |
| `#tpnode` | `./framework/index.js` | `import { Controller, Access, HttpError } from '#tpnode';` |
| `#framework/*` | `./framework/*` | `import { renderTracePanel } from '#framework/Trace.js';` |
| `#model` | `./app/common/model/index.js` | `import { Post, User } from '#model';` |
| `#model/*` | `./app/common/model/*` | `import { Post } from '#model/Post.js';` |
| `#service/*` | `./app/common/service/*` | `import { AuthService } from '#service/AuthService.js';` |
| `#middleware/*` | `./app/common/middleware/*` | `import { LogMiddleware } from '#middleware/LogMiddleware.js';` |
| `#extend/*` | `./extend/*` | `import DateHelper from '#extend/DateHelper.js';` |
| `#config/*` | `./config/*` | `import appConfig from '#config/app.js';` |
| `#app/*` | `./app/*` | `import { PostValidate } from '#app/index/validate/PostValidate.js';` |

## 新手示例

```js
import { Controller, Access } from '#tpnode';
import { Post, User } from '#model';
import { PostValidate } from '#app/index/validate/PostValidate.js';

export default class Blog extends Controller {
  static middleware = [Access.requireLogin()];

  async detail(id) {
    const post = await Post.find(id);
    if (!post) return this.error('文章不存在', '/blog', null, 404);
    return this.display('blog/detail', { post });
  }
}
```

## 新增自定义别名

1. 在 `package.json` 的 `"imports"` 中新增一条（**必须以 `#` 开头**）：
   ```json
   "#utils/*": "./app/common/utils/*"
   ```
2. 在 `jsconfig.json` 的 `compilerOptions.paths` 中同步加上：
   ```json
   "#utils/*": ["./app/common/utils/*"]
   ```
3. 重启服务即可生效，通配符 `*` 匹配的路径在导入时需保留 `.js` 后缀。
