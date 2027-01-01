export function compose(middlewares = []) {
  return function dispatch(ctx, finalHandler) {
    let index = -1;
    function step(i) {
      if (i <= index) {
        return Promise.reject(new Error('next() 在同一中间件中被多次调用'));
      }
      index = i;
      const fn = i < middlewares.length ? middlewares[i] : finalHandler;
      if (!fn) return Promise.resolve();
      try {
        return Promise.resolve(fn(ctx, () => step(i + 1)));
      } catch (err) {
        return Promise.reject(err);
      }
    }
    return step(0);
  };
}
