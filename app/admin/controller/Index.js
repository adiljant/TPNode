import { Controller } from '#tpnode';
import { User } from '#model/User.js';

export default class Index extends Controller {
  async index() {
    const userCount = await User.count();
    return this.display('index/index', {
      title: 'TPNode 管理后台',
      userCount,
      appName: this.request.appName,
      now: this.app.ext.DateHelper.now()
    });
  }
}
