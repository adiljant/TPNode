import { Validate } from '#tpnode';

export class PostValidate extends Validate {
  constructor() {
    super();
    this.rule = {
      title: 'require|min:2|max:60',
      content: 'require|min:5',
      user_id: 'require|integer'
    };
    this.message = {
      'title.require': '文章标题不能为空',
      'title.min': '文章标题至少 2 个字符',
      'title.max': '文章标题不能超过 60 个字符',
      'content.require': '文章内容不能为空',
      'content.min': '文章内容至少 5 个字符',
      'user_id.require': '作者 ID 不能为空'
    };
    this.scene = {
      create: ['title', 'content', 'user_id'],
      update: ['title', 'content']
    };
  }
}
