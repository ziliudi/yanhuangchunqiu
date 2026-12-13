#!/usr/bin/env python3
"""Build a crawlable static SEO version of the archive for Cloudflare Pages."""
import json, html, re, shutil
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "dist"
BASE = "https://chinastory.pages.dev"
DATA = ROOT / "data"

def esc(value):
    return html.escape(str(value or ""), quote=True)

def excerpt(text, limit=155):
    text = re.sub(r"\\s+", " ", str(text or "")).strip()
    return text[:limit].rstrip() + ("…" if len(text) > limit else "")

def page(title, description, canonical, body, schema):
    schema_text = json.dumps(schema, ensure_ascii=False).replace("</", "<\\/")
    return f'''<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(title)}</title><meta name="description" content="{esc(description)}">
<link rel="canonical" href="{esc(canonical)}">
<meta name="robots" content="index,follow,max-image-preview:large">
<meta property="og:type" content="article"><meta property="og:locale" content="zh_CN">
<meta property="og:site_name" content="炎黄春秋数字档案">
<meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(description)}">
<meta property="og:url" content="{esc(canonical)}">
<meta name="twitter:card" content="summary">
<link rel="stylesheet" href="/assets/style.css">
<script type="application/ld+json">{schema_text}</script>
</head><body><header class="masthead"><div class="masthead-inner">
<a class="brand" href="/"><span class="brand-kicker">DIGITAL ARCHIVE · 1999—2010</span>
<span class="brand-title">炎黄春秋</span><span class="brand-subtitle">历史 · 记忆 · 思想</span></a>
<nav class="top-nav" aria-label="主导航"><a href="/#archive">期刊目录</a><a href="/#search">全文检索</a><a href="/#about">关于本站</a></nav>
</div></header><main class="reader-section" style="display:block;max-width:900px;margin:48px auto;padding:0 22px">
{body}
</main><footer><span>炎黄春秋 · 数字杂志阅览室</span><span>1999—2010</span></footer></body></html>'''

def main():
    if OUT.exists(): shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    shutil.copy2(ROOT / "index.html", OUT / "index.html")
    verification = ROOT / "google787fc6bd7b7345dd.html"
    if verification.exists():
        shutil.copy2(verification, OUT / verification.name)
    shutil.copytree(ROOT / "assets", OUT / "assets")
    shutil.copytree(DATA, OUT / "data")
    catalog = json.loads((DATA / "index.json").read_text(encoding="utf-8"))
    urls = [BASE + "/"]
    for issue in catalog["issues"]:
        data = json.loads((ROOT / issue["path"]).read_text(encoding="utf-8"))
        year, num = data["year"], data["issue"]
        issue_slug = f"{year}-{num:02d}"
        issue_url = f"{BASE}/issue/{issue_slug}/"
        rows = []
        for article in data["articles"]:
            aid = article["id"]
            url = f"{BASE}/article/{aid}/"
            rows.append(f'<li><a href="/article/{esc(aid)}/">{esc(article["title"])}</a><span> · {esc(article.get("author") or "作者未标注")}</span></li>')
            content = [p.strip() for p in str(article.get("content") or "").splitlines() if p.strip()]
            text_body = "".join(f"<p>{esc(p)}</p>" for p in content)
            desc = excerpt(article.get("content") or article["title"])
            author = article.get("author") or ""
            byline = f'<p class="muted">{year}年第{num}期 · {esc(author or "作者未标注")}</p>'
            article_body = f'<p><a class="back-link" href="/issue/{issue_slug}/">← 返回本期目录</a></p><article class="article-body"><h1>{esc(article["title"])}</h1>{byline}{text_body}</article>'
            schema = {"@context":"https://schema.org","@type":"Article","headline":article["title"],"description":desc,"inLanguage":"zh-CN","mainEntityOfPage":url,"isPartOf":{"@type":"PublicationIssue","name":data["title"],"issueNumber":num,"datePublished":str(year)}}
            if author: schema["author"]={"@type":"Person","name":author}
            target = OUT / "article" / aid / "index.html"
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(page(f'{article["title"]}｜《炎黄春秋》{year}年第{num}期', desc, url, article_body, schema), encoding="utf-8")
            urls.append(url)
        issue_body = f'<p><a class="back-link" href="/">← 返回数字阅览室</a></p><h1>{esc(data["title"])}</h1><p class="muted">共 {len(data["articles"])} 篇文章</p><ol class="article-list">{"".join(rows)}</ol>'
        issue_schema={"@context":"https://schema.org","@type":"CollectionPage","name":data["title"],"description":f'《炎黄春秋》{year}年第{num}期文章目录，共{len(data["articles"])}篇。',"url":issue_url,"inLanguage":"zh-CN"}
        target=OUT/"issue"/issue_slug/"index.html"
        target.parent.mkdir(parents=True,exist_ok=True)
        target.write_text(page(f'{data["title"]}｜文章目录',f'浏览《炎黄春秋》{year}年第{num}期目录与文章全文。',issue_url,issue_body,issue_schema),encoding="utf-8")
        urls.append(issue_url)
    sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"<url><loc>{escape(u)}</loc></url>\n" for u in urls) + "</urlset>\n"
    (OUT / "sitemap.xml").write_text(sitemap, encoding="utf-8")
    (OUT / "robots.txt").write_text("User-agent: *\nAllow: /\nSitemap: " + BASE + "/sitemap.xml\n", encoding="utf-8")
    print(f"Built {len(catalog['issues'])} issue pages and {len(urls)-len(catalog['issues'])-1} article pages.")

if __name__ == "__main__":
    main()
