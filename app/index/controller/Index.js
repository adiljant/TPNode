import { Controller } from '#tpnode';
import { Post } from '#model/Post.js';

export default class Index extends Controller {
  async index() {
    const posts = await this.cache.remember('home_posts', async () => {
      const list = await Post.with(['user']).order('id', 'desc').select();
      return list.map((p) => p.toJSON());
    }, 60);

    return this.layout('layout/main')
      .assign({
        title: 'TPNode — 轻量易上手的 Node.js MVC 框架',
        posts,
        serverTime: this.app.ext.DateHelper.now(),
        demoPrice: this.app.helpers.formatMoney(99.5)
      })
      .display('index/index');
  }
}
