/** @type {import('@docusaurus/plugin-content-docs').SidebarsConfig} */
const sidebars = {
  tutorialSidebar: [
    'intro',
    {
      type: 'category',
      label: '基础',
      items: ['quickstart', 'structure', 'config', 'upgrade-and-extend'],
    },
    {
      type: 'category',
      label: '架构',
      items: ['multi-app', 'middleware', 'imports-alias'],
    },
    {
      type: 'category',
      label: '路由',
      items: ['routing'],
    },
    {
      type: 'category',
      label: '控制器',
      items: ['controller'],
    },
    {
      type: 'category',
      label: '请求',
      items: ['request'],
    },
    {
      type: 'category',
      label: '响应',
      items: ['response'],
    },
    {
      type: 'category',
      label: '数据库',
      items: ['database'],
    },
    {
      type: 'category',
      label: '模型',
      items: ['model-and-relations'],
    },
    {
      type: 'category',
      label: '视图',
      items: ['view-and-layout'],
    },
    {
      type: 'category',
      label: '错误和日志',
      items: ['error-log-debug'],
    },
    {
      type: 'category',
      label: '调试',
      items: ['debug'],
    },
    {
      type: 'category',
      label: '验证',
      items: ['validate'],
    },
    {
      type: 'category',
      label: '杂项',
      items: ['access', 'cache', 'session-lang-upload'],
    },
    {
      type: 'category',
      label: '命令行',
      items: ['cli'],
    },
    {
      type: 'category',
      label: '扩展库',
      items: ['extensions'],
    },
    {
      type: 'category',
      label: '附录',
      items: ['helpers', 'deployment', 'blog-tutorial', 'changelog'],
    },
  ],
};

export default sidebars;
