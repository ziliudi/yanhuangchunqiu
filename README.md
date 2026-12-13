# 《炎黄春秋》数字杂志阅览室

一个可直接部署到 Cloudflare Pages 的纯静态网站，无需数据库、构建命令或服务器端运行环境。

## 功能

- 按年份查看期刊目录，并进入每一期文章列表。
- 文章正文阅读页。
- 按关键词检索文章标题、作者与正文。
- 可限定年份检索；全文搜索按年份分片加载。
- 桌面与移动端自适应布局。

## 目录结构

```
.
├── index.html
├── _headers
├── assets/
│   ├── app.js
│   └── style.css
└── data/
    ├── index.json
    ├── search-1999.json ... search-2010.json
    └── issues/
        ├── 1999-10.json
        └── ...
```

## 导入馆藏数据

从本项目解析数据包 `炎黄春秋_解析数据包.zip` 解压后，将其中的 `data/` 文件夹和 `PARSE-REPORT.json` 放到本仓库根目录。保持原有文件夹层级，不要把 JSON 文件全部平铺到根目录。

数据包包含 134 期、2716 篇文章。原 EPUB 并非完整的全年全期合集：1999 年仅有第 10—12 期，2008 年仅有第 1—11 期。

## Cloudflare Pages 部署

1. 登录 Cloudflare，进入 **Workers & Pages**，选择 **Create application → Pages → Connect to Git**。
2. 选择 GitHub 仓库 `ziliudi/yanhuangchunqiu`。
3. Framework preset 选择 **None**。
4. Build command 留空；Build output directory 填 `/`（或按 Cloudflare 界面要求选择仓库根目录）。
5. 保存并部署。以后向 GitHub 的默认分支推送提交，Cloudflare Pages 会自动重新部署。

## 本地预览

在仓库根目录运行任意静态文件服务器，例如：

```bash
python -m http.server 8000
```

然后访问 `http://localhost:8000`。不要直接双击 HTML 文件打开，因为浏览器对本地 JSON 的读取会受到限制。

## 版权说明

本项目是对用户提供的 EPUB 进行结构化整理与检索展示的技术实现。原文版权及相关权利归其权利人所有。公开部署前，请确认你拥有将这些内容公开传播的相应授权。
