export async function LogMiddleware(ctx, next) {
  const start = Date.now();
  ctx.res.onBeforeSend((res) => {
    res.header('X-Response-Time', `${Date.now() - start}ms`);
  });
  await next();
}
