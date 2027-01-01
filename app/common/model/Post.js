import { Model } from '#tpnode';
import { User } from './User.js';

export class Post extends Model {
  static table = 'tp_post';
  static autoWriteTimestamp = true;
  static deleteTime = 'delete_time';

  user() {
    return this.belongsTo(User, 'user_id', 'id');
  }

  getStatusTextAttr(val, data) {
    const map = { 0: '草稿', 1: '已发布', 2: '已下线' };
    return map[data.status] ?? '未知';
  }
}
