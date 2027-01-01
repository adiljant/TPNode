// 用户自定义扩展：放置在 extend/ 目录下，升级框架内核绝不会覆盖此文件
export default {
  now() {
    return new Date().toISOString().slice(0, 19).replace('T', ' ');
  },
  shortDate(str = '') {
    return String(str).slice(0, 10);
  }
};
