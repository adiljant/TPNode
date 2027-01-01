import { LogMiddleware } from '#middleware/LogMiddleware.js';

export default function registerRoutes(Route) {
  // 支持伪静态后缀 .html
  Route.get('/', 'index/index');
  Route.get('/blog', 'blog/index');
  Route.get('/blog/:id', 'blog/detail').ext(['html', 'htm', '']);

  // 请求缓存示例（缓存 60 秒 + 自动 ETag / 304）
  Route.get('/cached/greet/:name', 'reqDemo/greet').ext(['html', '']).cache(60);

  // RESTful 资源路由（对应 Article 资源控制器）
  Route.resource('articles', 'article');

  // API 路由分组 + 中间件
  Route.group('/api', (r) => {
    r.get('/users', 'blog/users');
    r.post('/posts', 'blog/createPost');
  }, [LogMiddleware]);
}
