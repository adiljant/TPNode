import fs from 'node:fs';
import path from 'node:path';
import ejs from 'ejs';

export class View {
  constructor(app, appName) {
    this.app = app;
    this.appName = appName;
    this.config = app.config.view || {};
    this._vars = {};
    this._layout = this.config.layout || null;
  }

  assign(name, value) {
    if (typeof name === 'object' && name !== null) {
      Object.assign(this._vars, name);
    } else {
      this._vars[name] = value;
    }
    return this;
  }

  layout(layoutName) {
    this._layout = layoutName === false ? null : layoutName;
    return this;
  }

  _resolveTemplate(template) {
    const ext = this.config.view_suffix || '.ejs';
    const baseDir = path.join(this.app.rootDir, 'app', this.appName, 'view');
    const file = template.endsWith(ext) ? template : `${template}${ext}`;
    return path.join(baseDir, file);
  }

  async render(template, vars = {}) {
    const tplPath = this._resolveTemplate(template);
    if (!fs.existsSync(tplPath)) {
      throw new Error(`模板文件不存在: ${tplPath}`);
    }
    const mergedVars = {
      ...this._vars,
      ...vars,
      app: this.app,
      config: this.app.config,
      fn: this.app.helpers,
      url: (n, p = {}, s = undefined) => this.app.routers.get(this.appName)?.buildUrl(n, p, s) ?? n,
      lang: (key, v = {}) => this.app.lang?.get(key, v, this._vars.__lang__) ?? key
    };

    const baseDir = path.join(this.app.rootDir, 'app', this.appName, 'view');
    const opts = {
      filename: tplPath,
      root: baseDir,
      cache: Boolean(this.config.tpl_cache),
      async: false
    };

    const content = await ejs.renderFile(tplPath, mergedVars, opts);

    if (this._layout) {
      const layoutPath = this._resolveTemplate(this._layout);
      if (!fs.existsSync(layoutPath)) {
        throw new Error(`布局文件不存在: ${layoutPath}`);
      }
      return ejs.renderFile(layoutPath, { ...mergedVars, __CONTENT__: content, body: content }, {
        ...opts,
        filename: layoutPath
      });
    }
    return content;
  }
}
