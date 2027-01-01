import React from 'react';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';

export default function Home() {
  return (
    <Layout title="TPNode 开发手册" description="轻量、易上手的 Node.js MVC 框架">
      <main style={{ maxWidth: 960, margin: '80px auto', padding: '0 24px', textAlign: 'center' }}>
        <h1 style={{ fontSize: '3rem', marginBottom: 16 }}>TPNode</h1>
        <p style={{ fontSize: '1.25rem', color: '#555', marginBottom: 32 }}>
          轻量 · 零编译 · ThinkPHP 手感的 Node.js 原生 ESM 多应用 MVC 框架
        </p>
        <div style={{ display: 'flex', gap: 16, justifyContent: 'center' }}>
          <Link className="button button--primary button--lg" to="/docs/quickstart">
            5 分钟快速上手
          </Link>
          <Link className="button button--secondary button--lg" to="/docs/intro">
            浏览完整手册
          </Link>
        </div>
      </main>
    </Layout>
  );
}
