import crypto from 'node:crypto';

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * 零依赖 SVG 图形验证码（无需 canvas / ImageMagick）
 */
export class Captcha {
  static async create(cache, options = {}) {
    const length = Number(options.length || 4);
    const width = Number(options.width || 120);
    const height = Number(options.height || 40);
    const ttl = Number(options.ttl || 300);

    let code = '';
    for (let i = 0; i < length; i++) {
      code += CHARS[crypto.randomInt(0, CHARS.length)];
    }

    const id = crypto.randomBytes(12).toString('hex');
    if (cache) {
      await cache.set(`captcha:${id}`, code.toLowerCase(), ttl);
    }

    const colors = ['#0f766e', '#1d4ed8', '#b45309', '#be123c', '#6d28d9'];
    const lines = Array.from({ length: 4 }, () => {
      const x1 = crypto.randomInt(0, width);
      const y1 = crypto.randomInt(0, height);
      const x2 = crypto.randomInt(0, width);
      const y2 = crypto.randomInt(0, height);
      const c = colors[crypto.randomInt(0, colors.length)];
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-opacity="0.35" stroke-width="1.5"/>`;
    }).join('');

    const chars = code.split('').map((ch, idx) => {
      const x = 16 + idx * ((width - 24) / length);
      const y = height / 2 + crypto.randomInt(4, 10);
      const rot = crypto.randomInt(-18, 19);
      const c = colors[crypto.randomInt(0, colors.length)];
      return `<text x="${x}" y="${y}" fill="${c}" font-family="monospace" font-size="22" font-weight="bold" transform="rotate(${rot} ${x} ${y})">${ch}</text>`;
    }).join('');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
      `<rect width="100%" height="100%" fill="#f8fafc" rx="6"/>${lines}${chars}</svg>`;

    return { id, code, svg };
  }

  static async check(cache, id, input) {
    if (!cache || !id || !input) return false;
    const key = `captcha:${id}`;
    const expected = await cache.get(key, null);
    if (!expected) return false;
    await cache.delete(key); // 一次性消费
    return String(input).trim().toLowerCase() === String(expected).toLowerCase();
  }
}
