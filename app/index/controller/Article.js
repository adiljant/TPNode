import { ResourceController } from '#tpnode';

// 演示控制器中间件：仅对 save / update / delete 生效，或用 except 排除
async function MarkControllerMw(ctx, next) {
  ctx.res.onBeforeSend((res) => {
    res.header('X-Ctrl-Middleware', 'active');
  });
  await next();
}

/**
 * 资源控制器示例：配合 Route.resource('articles', 'article') 使用
 */
export default class Article extends ResourceController {
  static middleware = [
    { handler: MarkControllerMw, except: ['read'] }
  ];

  async initialize() {
    this.initialized = true;
  }

  async index() {
    return this.success('资源列表', {
      initialized: this.initialized,
      items: [{ id: 1, title: 'TPNode 资源控制器示例' }]
    });
  }

  async save() {
    return this.success('创建资源成功', this.request.post());
  }

  async read() {
    return this.success('资源详情', { id: Number(this.request.route('id')) });
  }

  async update() {
    return this.success('更新资源成功', {
      id: Number(this.request.route('id')),
      body: this.request.post()
    });
  }

  async delete() {
    return this.success('删除资源成功', { id: Number(this.request.route('id')) });
  }

  async emptyAction(name) {
    return this.error(`方法不存在（空操作兜底）: ${name}`, 404, null, 404);
  }
}
