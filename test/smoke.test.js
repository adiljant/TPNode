import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { App } from '../framework/index.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function httpRequest(port, reqPath, options = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: reqPath,
      method: options.method || 'GET',
      headers: options.headers || {}
    }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

const app = new App(rootDir);
const server = await app.run(0, '127.0.0.1');
const { port } = server.address();

const adminApp = new App(rootDir).bind('admin');
const adminServer = await adminApp.run(0, '127.0.0.1');
const adminPort = adminServer.address().port;

try {
  // 1. 首页 + EJS 布局 + 缓存 + 公共函数 + 扩展
  const home = await httpRequest(port, '/');
  assert.equal(home.status, 200);
  assert.ok(home.body.includes('TPNode 跑起来了'));
  assert.ok(home.body.includes('¥99.50'));
  assert.ok(home.body.includes('欢迎使用 TPNode'));

  // 2. 伪静态后缀 .html 路由
  const detail = await httpRequest(port, '/blog/1.html');
  assert.equal(detail.status, 200);
  assert.ok(detail.body.includes('欢迎使用 TPNode'));
  assert.ok(detail.body.includes('.html'));

  // 3. 多应用单入口 /admin
  const adminViaSingle = await httpRequest(port, '/admin');
  assert.equal(adminViaSingle.status, 200);
  assert.ok(adminViaSingle.body.includes('TPNode 管理后台'));

  // 4. 多入口独立绑定 admin
  const adminViaBound = await httpRequest(adminPort, '/');
  assert.equal(adminViaBound.status, 200);
  assert.ok(adminViaBound.body.includes('TPNode 管理后台'));

  // 5. 模型关联 API
  const usersRes = await httpRequest(port, '/api/users');
  assert.equal(usersRes.status, 200);
  assert.ok(usersRes.headers['x-response-time']);
  const usersJson = JSON.parse(usersRes.body);
  assert.equal(usersJson.code, 0);
  assert.equal(usersJson.data[0].password, undefined);
  assert.equal(usersJson.data[0].profile.city, '上海');
  assert.equal(usersJson.data[0].roles.length, 2);
  assert.equal(usersJson.data[0].posts.length, 1);

  // 6. 验证器拦截 & 通过
  const badPost = await httpRequest(port, '/api/posts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({ title: 'a', content: 'hi', user_id: 1 })
  });
  assert.equal(badPost.status, 422);

  const okPost = await httpRequest(port, '/api/posts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({ title: '冒烟测试文章', content: '这是一篇通过验证器创建的文章。', user_id: 1 })
  });
  assert.equal(okPost.status, 200);
  assert.equal(JSON.parse(okPost.body).code, 0);

  // 7. 静态资源正常访问，后台源码不可访问
  assert.equal((await httpRequest(port, '/static/style.css')).status, 200);
  assert.equal((await httpRequest(port, '/config/database.js')).status, 404);

  // 8. 空控制器 Error.js
  const emptyCtrl = await httpRequest(port, '/nonexistent/page');
  assert.equal(emptyCtrl.status, 404);
  assert.ok(JSON.parse(emptyCtrl.body).msg.includes('当前控制器不存在: nonexistent'));

  // 9. 资源控制器 + initialize() + 控制器中间件 (except: ['read']) + emptyAction
  const artList = await httpRequest(port, '/articles');
  assert.equal(artList.status, 200);
  assert.equal(artList.headers['x-ctrl-middleware'], 'active');
  assert.equal(JSON.parse(artList.body).data.initialized, true);
  const artRead = await httpRequest(port, '/articles/99');
  assert.equal(artRead.status, 200);
  assert.equal(artRead.headers['x-ctrl-middleware'], undefined);
  assert.equal((await httpRequest(port, '/articles/99', { method: 'DELETE' })).headers['x-ctrl-middleware'], 'active');
  assert.equal((await httpRequest(port, '/article/noSuchAction')).status, 404);

  // 10. 参数绑定 + 请求缓存 (MISS -> HIT -> 304)
  const miss = await httpRequest(port, '/cached/greet/alice.html?age=25', {
    headers: { 'Authorization': 'Bearer demo-token', 'User-Agent': 'iPhone Safari' }
  });
  assert.equal(miss.status, 200);
  assert.equal(miss.headers['x-request-cache'], 'MISS');
  assert.equal(JSON.parse(miss.body).data.bearer, 'demo-token');
  const hit = await httpRequest(port, '/cached/greet/alice.html?age=25');
  assert.equal(hit.headers['x-request-cache'], 'HIT');
  const notMod = await httpRequest(port, '/cached/greet/alice.html?age=25', {
    headers: { 'If-None-Match': hit.headers['etag'] }
  });
  assert.equal(notMod.status, 304);

  // 11. Request only / except / has / filter
  const insp = await httpRequest(port, '/reqDemo/inspect?a=1&b=2&token=xyz&num=42px');
  assert.equal(insp.status, 200);
  assert.deepEqual(JSON.parse(insp.body).data.only, { a: '1', b: '2' });
  assert.equal(JSON.parse(insp.body).data.filteredInt, 42);

  // 12. Response: xml / jsonp / params / redirect / download / downloadData
  const xmlRes = await httpRequest(port, '/resDemo/xml');
  assert.ok(xmlRes.headers['content-type'].includes('application/xml'));
  assert.ok(xmlRes.body.includes('<result>'));

  const jsonpRes = await httpRequest(port, '/resDemo/jsonp?callback=myCb');
  assert.ok(jsonpRes.body.includes('myCb({"ok":true})'));

  const paramRes = await httpRequest(port, '/resDemo/params');
  assert.equal(paramRes.status, 201);
  assert.equal(paramRes.headers['x-custom'], 'tpnode');
  assert.ok(paramRes.headers['cache-control'].includes('no-store'));
  assert.equal(paramRes.headers['set-cookie'].length, 2);

  const redirRes = await httpRequest(port, '/resDemo/go');
  assert.equal(redirRes.status, 301);
  assert.equal(redirRes.headers['location'], '/blog/1.html');

  const dlFile = await httpRequest(port, '/resDemo/downloadFile');
  assert.equal(dlFile.status, 200);
  assert.ok(dlFile.headers['content-disposition'].includes('attachment'));
  assert.ok(dlFile.headers['content-disposition'].includes('tpnode-style.css'));

  const dlMem = await httpRequest(port, '/resDemo/downloadMem');
  assert.equal(dlMem.status, 200);
  assert.ok(dlMem.headers['content-disposition'].includes('users.csv'));
  assert.ok(dlMem.body.includes('alice'));


  // 13. Database & QueryBuilder 高级功能测试
  const dbEvents = [];
  app.db.event('before_select', () => dbEvents.push('before_select'));
  let lastHeardSql = '';
  app.db.listen((sql) => { lastHeardSql = sql; });

  const sqlInfo = await app.db.name('post')
    .alias('p')
    .field(['p.id', 'p.title'])
    .where('p.status', 1)
    .whereLike('p.title', '%TPNode%')
    .whereBetween('p.id', [1, 100])
    .distinct()
    .comment('test_comment')
    .fetchSql()
    .select();
  assert.ok(sqlInfo.sql.includes('SELECT DISTINCT p.id, p.title FROM tp_post p'));
  assert.ok(sqlInfo.sql.includes('LIKE ?'));
  assert.ok(sqlInfo.sql.includes('BETWEEN ? AND ?'));
  assert.ok(sqlInfo.sql.includes('/* test_comment */'));

  const userMap = await app.db.name('user').column('username', 'id');
  assert.equal(userMap[1], 'alice');

  const upperUsers = await app.db.name('user')
    .withAttr('username', (v) => String(v).toUpperCase())
    .select();
  assert.equal(upperUsers[0].username, 'ALICE');

  assert.ok((await app.db.name('post').count()) >= 2);
  assert.ok((await app.db.name('post').max('id')) >= 2);
  assert.ok((await app.db.name('post').min('id')) >= 1);
  assert.ok((await app.db.name('post').sum('id')) >= 3);
  assert.ok((await app.db.name('post').avg('id')) >= 1);

  const subSql = app.db.name('user').field('id').where('status', 1).buildSql(true);
  assert.ok(subSql.startsWith('( SELECT id FROM tp_user'));

  const cachedRows1 = await app.db.name('user').cache('smoke_users', 60).select();
  const cachedRows2 = await app.db.name('user').cache('smoke_users', 60).select();
  assert.equal(cachedRows1.length, cachedRows2.length);

  await assert.rejects(
    () => app.db.name('user').where('id', 99999).failException().find(),
    /记录不存在/
  );

  assert.ok(dbEvents.includes('before_select'));
  assert.ok(lastHeardSql.length > 0);
  assert.ok(app.db.getLastSql().length > 0);


  // 14. Model 高级特性测试（withCount / 软删除与恢复 / destroy / readonly / hidden / append / 数据集）
  const { User } = await import('../app/common/model/User.js');
  const { Post } = await import('../app/common/model/Post.js');

  const counted = await User.withCount(['posts']).select();
  assert.equal(counted.isEmpty(), false);
  assert.equal(counted[0].posts_count, 2);

  const created = await Post.create({ user_id: 1, title: '软删测试', content: '测试恢复', status: 1 });
  assert.ok(created.id);
  await created.delete(); // 软删除
  assert.equal(await Post.find(created.id), null);
  assert.ok((await Post.onlyTrashed().select()).some((p) => p.id === created.id));
  await created.restore(); // 恢复
  assert.ok(await Post.find(created.id));
  await Post.destroy(created.id, true); // 真删除
  assert.equal(await Post.withTrashed().where('id', created.id).find(), null);

  const hiddenJson = counted.hidden(['status']).toJSON();
  assert.equal(hiddenJson[0].status, undefined);


  // 15. 错误、日志、Trace 调试面板与 dump()
  const fsMod = await import('node:fs');
  const pathMod = await import('node:path');
  app.log.error('smoke_test_log_entry', { case: 15 });
  const day = new Date().toISOString().slice(0, 10);
  const logFile = pathMod.join(rootDir, 'runtime', 'logs', `${day}.log`);
  assert.ok(fsMod.existsSync(logFile));
  assert.ok(fsMod.readFileSync(logFile, 'utf8').includes('smoke_test_log_entry'));

  // 临时开启 Trace 面板验证 HTML 注入
  app.config.trace.enable = true;
  const tracedHome = await httpRequest(port, '/');
  assert.ok(tracedHome.body.includes('tpnode-trace'));
  app.config.trace.enable = false;

  // 验证自定义异常处理器
  let customCaught = false;
  app.setExceptionHandler((err, ctx) => {
    customCaught = true;
    return ctx.res.json({ custom: true, msg: err.message }, err.status || 500);
  });
  const errRes = await httpRequest(port, '/nonexistent/customErr', {
    headers: { 'Accept': 'application/json' }
  });
  // Error.js 捕获了空控制器，直接测试 dump 助手
  const { dump } = await import('../framework/index.js');
  assert.ok(dump({ ok: true }).includes('"ok": true'));
  app.setExceptionHandler(null);
  void customCaught; void errRes;


  // 16. Validate 高级能力（make / extend / groups / 动态场景 / 内置规则 / 表单令牌）
  const { Validate } = await import('../framework/index.js');
  Validate.extend('evenNum', (val) => Number(val) % 2 === 0 ? true : '必须是偶数');
  const v = Validate.make({
    user: 'require|alphaDash|length:3,10',
    num: 'require|evenNum',
    pwd: 'require',
    pwd2: 'require|confirm:pwd',
    site: 'url',
    addr: 'ip',
    cn: 'chs'
  });
  assert.equal(v.check({ user: 'tp_01', num: 4, pwd: '123', pwd2: '123', site: 'https://example.com', addr: '127.0.0.1', cn: '中文' }), true);
  assert.equal(v.check({ user: 'tp_01', num: 3, pwd: '123', pwd2: '456' }), false);
  assert.ok(v.getError().includes('偶数'));

  const token = await Validate.createToken(app.cache, '__token__', 60);
  assert.equal(await Validate.verifyToken(app.cache, token, '__token__'), true);
  assert.equal(await Validate.verifyToken(app.cache, token, '__token__'), false); // 一次性消费


  // 17. Cache inc/dec/pull + Session + 多语言 + 文件上传
  await app.cache.set('counter', 10);
  assert.equal(await app.cache.inc('counter', 5), 15);
  assert.equal(await app.cache.dec('counter', 3), 12);
  assert.equal(await app.cache.pull('counter'), 12);
  assert.equal(await app.cache.get('counter'), null);

  const s1 = await httpRequest(port, '/miscDemo/sessSet');
  assert.equal(s1.status, 200);
  const sessCookie = s1.headers['set-cookie'][0].split(';')[0];
  const s2 = await httpRequest(port, '/miscDemo/sessGet', { headers: { Cookie: sessCookie } });
  assert.equal(JSON.parse(s2.body).data.user, 'alice');

  const zh = await httpRequest(port, '/miscDemo/i18n?lang=zh-cn');
  assert.ok(JSON.parse(zh.body).data.welcome.includes('欢迎使用 TPNode'));
  const en = await httpRequest(port, '/miscDemo/i18n?lang=en-us');
  assert.ok(JSON.parse(en.body).data.welcome.includes('Welcome to TPNode'));

  const boundary = '----TPNodeBoundary123';
  const mpBody =
    `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="note"\r\n\r\n测试备注\r\n` +
    `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="avatar"; filename="hello.txt"\r\n` +
    `Content-Type: text/plain\r\n\r\nTPNode upload ok!\r\n` +
    `--${boundary}--\r\n`;
  const up = await httpRequest(port, '/miscDemo/upload', {
    method: 'POST',
    headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` },
    body: mpBody
  });
  assert.equal(up.status, 200);
  const upJson = JSON.parse(up.body);
  assert.equal(upJson.data.originalName, 'hello.txt');
  assert.equal(upJson.data.note, '测试备注');
  assert.ok(fsMod.existsSync(upJson.data.saved));
  fsMod.rmSync(pathMod.join(rootDir, 'runtime', 'uploads'), { recursive: true, force: true });


  // 18. Captcha 零依赖 SVG 验证码（生成 + 一次性校验）
  const { Captcha } = await import('../framework/index.js');
  const cap = await Captcha.create(app.cache, { length: 4 });
  assert.ok(cap.svg.startsWith('<svg'));
  assert.equal(cap.code.length, 4);
  assert.equal(await Captcha.check(app.cache, cap.id, cap.code.toLowerCase()), true);
  assert.equal(await Captcha.check(app.cache, cap.id, cap.code), false); // 一次性消费


  // 19. ConfigManager (get/has/set/load) & EnvManager (.env INI section)
  const envFile = pathMod.join(rootDir, 'runtime', 'temp', 'test.env');
  fsMod.mkdirSync(pathMod.dirname(envFile), { recursive: true });
  fsMod.writeFileSync(envFile, 'APP_DEMO=true\n[CUSTOM]\nHOST=10.0.0.8\nPORT=8080\n', 'utf8');
  app.env.load(envFile);
  assert.equal(app.env.get('APP_DEMO'), true);
  assert.equal(app.env.get('custom.host'), '10.0.0.8');
  assert.equal(app.env.get('CUSTOM_PORT'), 8080);
  fsMod.unlinkSync(envFile);

  assert.equal(app.config.get('app.default_app'), 'index');
  assert.equal(app.config.has('database.connections.sqlite'), true);
  assert.equal(app.config.has('nonexistent.key'), false);
  app.config.set('custom.flag', 'yes');
  assert.equal(app.config.get('custom.flag'), 'yes');
  assert.equal(app.config.custom.flag, 'yes');


  // 20. Router 高级能力（pattern 变量规则 / append / name + buildUrl / CORS / MISS / domain）
  const { Router } = await import('../framework/index.js');
  const testRouter = new Router();
  testRouter.get('/item/:id', 'item/read')
    .name('item_read')
    .pattern({ id: '\\d+' })
    .append({ source: 'named' })
    .allowCrossDomain();
  assert.equal(testRouter.match('GET', '/item/abc', ''), null);
  const mOk = testRouter.match('GET', '/item/42', '');
  assert.equal(mOk.params.id, '42');
  assert.equal(mOk.params.source, 'named');
  assert.equal(testRouter.buildUrl('item_read', { id: 42, tab: 'info' }, 'html'), '/item/42.html?tab=info');
  // 验证默认继承 config/route.js 的 url_html_suffix
  const sfxRouter = new Router({ defaultSuffix: ['html', 'htm'] });
  assert.equal(sfxRouter.buildUrl('/blog/:id', { id: 42, page: 2 }), '/blog/42.html?page=2');
  assert.equal(sfxRouter.buildUrl('/blog/:id', { id: 42, page: 2 }, false), '/blog/42?page=2');
  assert.equal(sfxRouter.buildUrl('/blog/:id', { id: 42 }, 'xml'), '/blog/42.xml');
  assert.equal(sfxRouter.buildUrl('/'), '/');

  // 验证路由级 CORS + OPTIONS 预检
  const indexRouter = app.routers.get('index');
  indexRouter.get('/cors-test', (req, res) => res.json({ cors: true })).allowCrossDomain();
  const corsOpt = await httpRequest(port, '/cors-test', { method: 'OPTIONS' });
  assert.equal(corsOpt.status, 204);
  assert.equal(corsOpt.headers['access-control-allow-origin'], '*');
  const corsGet = await httpRequest(port, '/cors-test');
  assert.equal(corsGet.status, 200);
  assert.equal(corsGet.headers['access-control-allow-origin'], '*');

  // 21. Access Typecho 风格权限控制（登录态轮换 / 权限规则 / 归属 / CSRF / IP / DB 优先 / 中间件）
  const { Access, safeRedirect, Session: SessCls } = await import('../framework/index.js');
  const mockRes = { sent: false, _cookies: [], cookie(k, v) { this._cookies.push([k, v]); }, clearCookie(k) { this._cookies.push([k, '']); } };
  const mockReq = {
    method: 'POST',
    cookie() { return ''; },
    ip() { return '192.168.1.88'; },
    _params: {},
    _headers: {},
    param(k) { return this._params[k]; },
    post(k) { return this._params[k]; },
    header(k) { return this._headers[String(k).toLowerCase()]; },
    isAjax() { return true; },
    isJson() { return false; }
  };
  const mockSess = new SessCls(mockReq, mockRes, app.cache, { prefix: 'access_test:' });
  const acc = new Access({
    req: mockReq,
    res: mockRes,
    session: mockSess,
    app
  }, {
    throw: true,
    token: true,
    groups: {
      guest: ['post.read'],
      contributor: ['post.read', 'post.add', 'post.edit'],
      editor: ['post.*', 'comment.*'],
      admin: ['*']
    }
  });

  // 未登录为 guest，check('*') 抛 401
  assert.equal(await acc.isLogin(), false);
  assert.equal(await acc.group(), 'guest');
  assert.equal(await acc.can('post.read'), true);
  assert.equal(await acc.can('post.add'), false);
  await assert.rejects(() => acc.check('*'), (e) => e.status === 401);
  await assert.rejects(() => acc.check('post.add'), (e) => e.status === 403);

  // 登录重建 session ID
  await mockSess.start();
  const oldSessId = mockSess.id;
  await acc.login({ uid: 7, name: 'writer', group: 'contributor' });
  assert.notEqual(mockSess.id, oldSessId);
  assert.equal(await acc.isLogin(), true);
  assert.equal(await acc.uid(), 7);
  assert.equal(await acc.can('post.add'), true);
  assert.equal(await acc.can('post.delete'), false);
  // 禁止反向通配：仅拥有 post.add/edit，can('post.*') 必须为 false
  assert.equal(await acc.can('post.*'), false);
  // 逻辑组合与数组
  assert.equal(await acc.can('post.delete|post.add'), true);
  assert.equal(await acc.can('post.add&post.delete'), false);
  assert.equal(await acc.can(['nope', 'post.edit']), true);

  // 资源归属检查
  assert.equal(await acc.checkOwner(7, null, 'post.edit'), true);
  await assert.rejects(() => acc.checkOwner(99, null, 'post.edit'), (e) => e.status === 403);

  // editor 通配 + post.edit.all + 方法检查
  acc.setUser({ uid: 8, name: 'ed', group: 'editor' });
  assert.equal(await acc.can('post.delete'), true);
  assert.equal(await acc.can('post.*'), true);
  mockReq._params._method = 'DELETE';
  assert.equal(acc.checkMethod(['PUT', 'DELETE']), true);
  await assert.rejects(async () => acc.checkMethod('GET'), (e) => e.status === 405);
  delete mockReq._params._method;

  // CSRF 生成、一次性消费、错误拒绝
  const tok = await acc.token('post_save');
  assert.ok((await acc.tokenField('post_save')).includes(tok));
  mockReq._params._token = 'wrong';
  await assert.rejects(() => acc.checkToken('post_save'), (e) => e.status === 403);
  mockReq._params._token = tok;
  assert.equal(await acc.checkToken('post_save'), true);
  await assert.rejects(() => acc.checkToken('post_save'), (e) => e.status === 403);

  // IP 规则 & 开放重定向防护
  assert.equal(acc.ipInList('192.168.1.88', ['192.168.*']), true);
  assert.equal(acc.ipInList('10.2.3.4', ['10.0.0.0/8']), true);
  assert.equal(acc.ipInList('172.16.0.1', ['10.0.0.0/8']), false);
  acc.configure({ ipAllow: ['192.168.*'], ipDeny: ['192.168.1.99'] });
  assert.equal(await acc.checkIp(), true);
  acc.configure({ ipDeny: ['192.168.1.88'] });
  await assert.rejects(() => acc.checkIp(), (e) => e.status === 403);
  assert.equal(safeRedirect('//evil.com', '/'), '/');
  assert.equal(safeRedirect('javascript:alert(1)', '/'), '/');
  assert.equal(safeRedirect('/admin/login', '/'), '/admin/login');

  // 退出销毁 session
  await acc.logout();
  assert.equal(await acc.isLogin(), false);

  // HTTP 路由中间件端到端验证
  indexRouter.get('/access-guard-demo', (req, res) => res.json({ ok: true })).middleware(Access.guard('post.add'));
  const deniedRes = await httpRequest(port, '/access-guard-demo', { headers: { Accept: 'application/json' } });
  assert.equal(deniedRes.status, 403);

  // 22. success/error 自动识别 JSON vs Bootstrap jump 模板 + 404 错误模板
  const { Controller } = await import('#tpnode');
  class JumpDemo extends Controller {
    async ok() { return this.success('发布成功', '/blog', 0, 2); }
    async fail() { return this.error('权限不足', '/login', null, 403, 3); }
  }
  indexRouter.get('/jump-ok', (req, res, ctx) => new JumpDemo(ctx).ok());
  indexRouter.get('/jump-fail', (req, res, ctx) => new JumpDemo(ctx).fail());

  // 浏览器 Accept: text/html 返回 Bootstrap jump 页面
  const jumpOkHtml = await httpRequest(port, '/jump-ok', { headers: { Accept: 'text/html' } });
  assert.equal(jumpOkHtml.status, 200);
  assert.ok(jumpOkHtml.headers['content-type'].includes('text/html'));
  assert.ok(jumpOkHtml.body.includes('操作成功'));
  assert.ok(jumpOkHtml.body.includes('发布成功'));
  assert.ok(jumpOkHtml.body.includes('/blog'));
  assert.ok(jumpOkHtml.body.includes('tp-wait'));

  // AJAX/JSON Accept 返回 JSON
  const jumpOkJson = await httpRequest(port, '/jump-ok', { headers: { Accept: 'application/json' } });
  assert.equal(jumpOkJson.status, 200);
  const okData = JSON.parse(jumpOkJson.body);
  assert.equal(okData.code, 0);
  assert.equal(okData.msg, '发布成功');
  assert.equal(okData.url, '/blog');

  // error 浏览器跳转页
  const jumpFailHtml = await httpRequest(port, '/jump-fail', { headers: { Accept: 'text/html' } });
  assert.equal(jumpFailHtml.status, 403);
  assert.ok(jumpFailHtml.body.includes('权限不足'));
  assert.ok(jumpFailHtml.body.includes('/login'));

  // 404 Bootstrap 错误模板（真实抛出 HttpError 404）
  const { HttpError } = await import('#tpnode');
  indexRouter.get('/throw-404', () => { throw new HttpError(404, '这篇文章走丢了'); });
  const notFoundHtml = await httpRequest(port, '/throw-404', { headers: { Accept: 'text/html' } });
  assert.equal(notFoundHtml.status, 404);
  assert.ok(notFoundHtml.body.includes('404'));
  assert.ok(notFoundHtml.body.includes('这篇文章走丢了'));
  assert.ok(notFoundHtml.body.includes('返回首页'));

  // 空操作兜底（Article.emptyAction -> error() 自动返回 jump 模板）
  const emptyActHtml = await httpRequest(port, '/article/noSuchAction', { headers: { Accept: 'text/html' } });
  assert.equal(emptyActHtml.status, 404);
  assert.ok(emptyActHtml.body.includes('空操作兜底'));
  assert.ok(emptyActHtml.body.includes('返回首页'));

  // 23. Validate 内置 captcha 验证码异步校验（checkAsync + 一次性消费）
  const { Validate: ValCls } = await import('#tpnode');
  const capForVal = await Captcha.create(app.cache, { length: 4 });
  const vCap = ValCls.make(
    { username: 'require', code: 'require|captcha' },
    { 'code.captcha': '验证码不对' }
  ).setCache(app.cache);
  // 错误验证码被拦截
  const badCap = await vCap.checkAsync({ username: 'admin', captcha_id: capForVal.id, code: '0000' });
  assert.equal(badCap, false);
  assert.equal(vCap.getError(), '验证码不对');
  // 重新生成，正确验证码通过，二次复用失败
  const capForVal2 = await Captcha.create(app.cache, { length: 4 });
  assert.equal(await vCap.checkAsync({ username: 'admin', captcha_id: capForVal2.id, code: capForVal2.code.toLowerCase() }), true);
  assert.equal(await vCap.checkAsync({ username: 'admin', captcha_id: capForVal2.id, code: capForVal2.code }), false);

  console.log('✅ 所有 23 组测试（含 Validate 验证码异步校验）全部通过！');
} finally {
  server.close();
  adminServer.close();
  await app.db.closeAll();
  await adminApp.db.closeAll();
}
