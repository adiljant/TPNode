// 全局公共函数：所有应用、控制器、视图模板(fn.xxx) 均可直接调用
// 升级框架内核时绝不会覆盖此文件

export function formatMoney(amount, symbol = '¥') {
  return `${symbol}${Number(amount || 0).toFixed(2)}`;
}

export function maskMobile(mobile = '') {
  return String(mobile).replace(/(\d{3})\d{4}(\d{4})/, '$1****$2');
}

export function slugify(text = '') {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\u4e00-\u9fa5-]/g, '');
}
