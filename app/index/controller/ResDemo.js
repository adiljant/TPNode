import { Controller } from '#tpnode';

export default class ResDemo extends Controller {
  async xml() {
    return this.response.xml({ code: 0, msg: 'ok', items: ['a', 'b'] }, 'result');
  }

  async jsonp() {
    const cb = this.request.get('callback', 'cb');
    return this.response.jsonp({ ok: true }, cb);
  }

  async params() {
    return this.response
      .code(201)
      .contentType('application/json')
      .header('X-Custom', 'tpnode')
      .allowCache(false)
      .cookie('theme', 'dark', { maxAge: 3600, httpOnly: true })
      .clearCookie('old_token')
      .json({ code: this.response.getCode(), ok: true });
  }

  async go() {
    return this.response.redirect('/blog/1.html', 301);
  }

  async downloadFile() {
    return this.response.download('public/static/style.css', 'tpnode-style.css', {
      expire: 300
    });
  }

  async downloadMem() {
    return this.response.downloadData('id,name\n1,alice\n2,bob\n', 'users.csv');
  }
}
