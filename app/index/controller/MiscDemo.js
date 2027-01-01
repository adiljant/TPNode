import { Controller } from '#tpnode';

export default class MiscDemo extends Controller {
  async sessSet() {
    await this.session.set('user', 'alice');
    return this.success('Session 已写入', { sid: this.session.id });
  }

  async sessGet() {
    const user = await this.session.get('user');
    return this.success('读取 Session', { user });
  }

  async i18n() {
    return this.success('多语言测试', {
      welcome: this.lang('welcome', { name: 'TPNode' })
    });
  }

  async upload() {
    const file = this.request.file('avatar');
    if (!file) {
      return this.error('未接收到上传文件', 400);
    }
    const saved = file.move('runtime/uploads', `upload_${Date.now()}.${file.ext || 'txt'}`);
    return this.success('上传成功', {
      originalName: file.originalName,
      size: file.size,
      note: this.request.post('note', ''),
      saved
    });
  }
}
