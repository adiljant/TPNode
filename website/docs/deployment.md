---
id: deployment
title: 部署与源码保护
sidebar_position: 17
---

## 1. 使用 PM2 守护进程

```bash
npm install -g pm2
pm2 start public/index.js --name tpnode-web
pm2 start public/admin.js --name tpnode-admin
pm2 save
```

## 2. Nginx 反向代理配置

```nginx
server {
    listen 80;
    server_name example.com;

    # 静态资源直接交给 Nginx，性能更高
    location /static/ {
        alias /var/www/tpnode/public/static/;
        expires 7d;
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

## 3. 私有化交付时的源码保护

如果部署在客户服务器上不想放明文 JS，可以采用以下组合：

1. **V8 字节码（Bytenode）**：把核心控制器/模型编译为 `.jsc` 二进制字节码；
2. **代码混淆**：使用 `javascript-obfuscator` 处理关键模块；
3. **高敏感逻辑云端化**：将授权校验或核心算法放在你自己的云端 API。

## 4. 启动 Docusaurus 文档站

```bash
cd website
npm install
npm start       # 开发预览（http://localhost:3005）
npm run build   # 构建纯静态 HTML 到 website/build/
```
