import { Controller } from '#tpnode';

/**
 * 空控制器示例：当请求的控制器不存在时自动命中此处
 */
export default class Error extends Controller {
  async index(ctrlName, actionName) {
    return this.response.code(404).json({
      code: 404,
      msg: `当前控制器不存在: ${ctrlName || this.request.controller}`,
      action: actionName || this.request.action
    });
  }
}
