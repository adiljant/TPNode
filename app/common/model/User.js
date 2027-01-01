import { Model } from '#tpnode';
import { Profile } from './Profile.js';
import { Post } from './Post.js';
import { Role } from './Role.js';

export class User extends Model {
  static table = 'tp_user';
  static autoWriteTimestamp = true;
  static hidden = ['password'];

  profile() {
    return this.hasOne(Profile, 'user_id', 'id');
  }

  posts() {
    return this.hasMany(Post, 'user_id', 'id');
  }

  roles() {
    return this.belongsToMany(Role, 'tp_user_role', 'role_id', 'user_id');
  }

  getStatusTextAttr(val, data) {
    return data.status === 1 ? '正常' : '禁用';
  }
}
