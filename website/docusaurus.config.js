// @ts-check
import { themes as prismThemes } from 'prism-react-renderer';

/** @type {import('@docusaurus/types').Config} */
const config = {
  title: 'TPNode 开发手册',
  tagline: '轻量、零编译、ThinkPHP 手感的 Node.js 多应用 MVC 框架',
  url: 'https://tpnode.example.com',
  baseUrl: '/',
  onBrokenLinks: 'warn',
  onBrokenMarkdownLinks: 'warn',
  i18n: {
    defaultLocale: 'zh-Hans',
    locales: ['zh-Hans'],
  },
  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.js',
          routeBasePath: 'docs',
        },
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      },
    ],
  ],
  themeConfig: {
    navbar: {
      title: 'TPNode',
      items: [
        { type: 'docSidebar', sidebarId: 'tutorialSidebar', position: 'left', label: '完全开发手册' },
        { to: '/docs/quickstart', label: '快速开始', position: 'left' },
        { to: '/docs/blog-tutorial', label: '综合实战', position: 'left' },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: '文档',
          items: [
            { label: '简介', to: '/docs/intro' },
            { label: '路由与后缀', to: '/docs/routing' },
            { label: '模型与关联', to: '/docs/model-and-relations' },
          ],
        },
        {
          title: '进阶',
          items: [
            { label: '升级与自定义扩展', to: '/docs/upgrade-and-extend' },
            { label: '部署与源码保护', to: '/docs/deployment' },
          ],
        },
      ],
      copyright: `Copyright © ${new Date().getFullYear()} TPNode. Built with Docusaurus.`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
      additionalLanguages: ['bash', 'json', 'nginx', 'sql'],
    },
  },
};

export default config;
