import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export class LangManager {
  constructor(rootDir, config = {}) {
    this.rootDir = rootDir;
    this.config = {
      default_lang: 'zh-cn',
      allow_lang_list: ['zh-cn', 'en-us'],
      detect_var: 'lang',
      cookie_var: 'TPNODE_LANG',
      ...config
    };
    this.packs = new Map();
  }

  async load() {
    const langDir = path.join(this.rootDir, 'app', 'lang');
    if (!fs.existsSync(langDir)) return;
    for (const file of fs.readdirSync(langDir)) {
      if (!file.endsWith('.js')) continue;
      const langName = path.basename(file, '.js').toLowerCase();
      const mod = await import(pathToFileURL(path.join(langDir, file)).href);
      if (mod?.default && typeof mod.default === 'object') {
        this.packs.set(langName, mod.default);
      }
    }
  }

  detect(req) {
    const allowed = (this.config.allow_lang_list || []).map((s) => s.toLowerCase());
    const qLang = String(req.get(this.config.detect_var, '')).toLowerCase();
    if (qLang && (allowed.length === 0 || allowed.includes(qLang))) return qLang;

    const cLang = String(req.cookie(this.config.cookie_var, '')).toLowerCase();
    if (cLang && (allowed.length === 0 || allowed.includes(cLang))) return cLang;

    const header = String(req.header('accept-language', '')).toLowerCase();
    if (header) {
      const first = header.split(',')[0].split(';')[0].trim();
      if (this.packs.has(first)) return first;
      const prefix = first.split('-')[0];
      for (const name of this.packs.keys()) {
        if (name.startsWith(prefix)) return name;
      }
    }
    return String(this.config.default_lang || 'zh-cn').toLowerCase();
  }

  get(key, vars = {}, lang = null) {
    const target = String(lang || this.config.default_lang || 'zh-cn').toLowerCase();
    const pack = this.packs.get(target) || this.packs.get(this.config.default_lang) || {};
    let text = pack[key] !== undefined ? String(pack[key]) : String(key);
    if (vars && typeof vars === 'object') {
      for (const [k, v] of Object.entries(vars)) {
        text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
      }
    }
    return text;
  }
}
