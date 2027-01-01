import { Controller } from '#tpnode';
import { Post } from '#model/Post.js';
import { User } from '#model/User.js';
import { PostValidate } from '#app/index/validate/PostValidate.js';

export default class Blog extends Controller {
  async index() {
    const page = Number(this.request.get('page', 1));
    const list = await Post.with(['user']).order('id', 'desc').paginate(10, page);
    return this.json({
      ...list,
      data: list.data.map((p) => p.toJSON())
    });
  }

  async detail() {
    const id = Number(this.request.param('id'));
    const post = await Post.with(['user']).where('id', id).find();
    if (!post) {
      return this.response.code(404).html('<h1>文章不存在</h1>');
    }
    return this.layout('layout/main')
      .assign({
        title: post.title,
        post: post.toJSON(),
        ext: this.request.ext
      })
      .display('blog/detail');
  }

  async users() {
    const users = await User.with(['profile', 'posts', 'roles']).select();
    return this.success('查询成功', users.map((u) => u.toJSON()));
  }

  async createPost() {
    const body = this.request.post();
    this.validate(body, PostValidate, 'create');
    const post = await Post.create({
      title: body.title,
      content: body.content,
      user_id: Number(body.user_id),
      status: 1
    });
    await this.cache.delete('home_posts');
    return this.success('发布成功', post.toJSON());
  }
}
