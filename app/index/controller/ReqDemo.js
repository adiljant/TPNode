import { Controller } from '#tpnode';

export default class ReqDemo extends Controller {
  // 演示参数绑定：直接把 query / route / post 参数注入形参
  async greet(name = 'guest', age) {
    return this.success('参数绑定成功', {
      name,
      age: age ? Number(age) : null,
      method: this.request.method,
      domain: this.request.domain(),
      isMobile: this.request.isMobile(),
      ext: this.request.getExt(),
      bearer: this.request.bearerToken()
    });
  }

  async inspect() {
    return this.success('请求信息详情', {
      fullUrl: this.request.fullUrl(),
      baseUrl: this.request.baseUrl(),
      pathinfo: this.request.pathinfo(),
      scheme: this.request.scheme(),
      protocol: this.request.protocol(),
      ip: this.request.ip(),
      only: this.request.only(['a', 'b'], 'get'),
      except: this.request.except(['token'], 'get'),
      hasA: this.request.has('a', 'get'),
      rawBody: this.request.getContent(),
      filteredInt: this.request.get('num', 0, 'int')
    });
  }
}
