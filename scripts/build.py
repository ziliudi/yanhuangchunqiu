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
<link rel="canonical" href="{esc(canonical)}">\n<link rel="icon" type="image/svg+xml" href="/assets/favicon.svg">
<meta name="robots" content="index,follow,max-image-preview:large">
<meta property="og:type" content="article"><meta property="og:locale" content="zh_CN">
<meta property="og:site_name" content="炎黄春秋数字档案">
<meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(description)}">
<meta property="og:url" content="{esc(canonical)}">
<meta name="twitter:card" content="summary">
<link rel="stylesheet" href="/assets/style.css">
<script type="application/ld+json">{schema_text}</script>
</head><body><header class="masthead"><div class="masthead-inner">
<a class="brand" href="/" aria-label="炎黃春秋 ChinaStory 首页"><img src="/assets/brand.svg" alt="炎黃春秋 CHINASTORY" class="brand-logo"></a>
<nav class="top-nav" id="site-navigation" aria-label="主导航"><a href="/#archive">期刊目录</a><a href="/#search">全文检索</a><a href="/about/">杂志沿革</a><a href="/#about">关于本站</a></nav>
<div class="more-nav-wrap"><button class="nav-toggle" type="button" aria-expanded="false" aria-controls="more-navigation" aria-label="展开更多栏目"><span></span><span></span><span></span></button><nav class="more-nav" id="more-navigation" aria-label="更多栏目"><a href="/dajia/">腾讯·大家</a></nav></div>
<script>const t=document.querySelector(".nav-toggle"),n=document.querySelector("#more-navigation");t?.addEventListener("click",()=>{{const e=t.getAttribute("aria-expanded")==="true";t.setAttribute("aria-expanded",String(!e));t.setAttribute("aria-label",e?"展开更多栏目":"收起更多栏目");n.classList.toggle("is-open",!e)}});n?.addEventListener("click",e=>{{if(e.target.closest("a")){{n.classList.remove("is-open");t.setAttribute("aria-expanded","false")}}}});document.addEventListener("click",e=>{{if(!e.target.closest(".more-nav-wrap")){{n.classList.remove("is-open");t.setAttribute("aria-expanded","false")}}}});</script>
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
    dajia_dir = ROOT / "dajia"
    if dajia_dir.exists():
        shutil.copytree(dajia_dir, OUT / "dajia")
        # Generate first-party full-text pages for Tencent Dajia entries.
        dajia_data_file = dajia_dir / "dajia_articles_all.json"
        if dajia_data_file.exists():
            dajia_articles = json.loads(dajia_data_file.read_text(encoding="utf-8"))
            for article_index, article in enumerate(dajia_articles):
                article_url = f"{BASE}/dajia/article/{article_index}/"
                title = article.get("title") or "无标题"
                author = article.get("author") or "作者未标注"
                date = article.get("date") or article.get("published_at") or "日期未标注"
                raw = str(article.get("content") or article.get("excerpt") or "")
                blocks = []
                for block in re.split(r"\n\s*\n", raw):
                    block = block.strip()
                    if not block:
                        continue
                    image_match = re.fullmatch(r"!\[([^]]*)\]\((https?://[^ )]+)\)", block)
                    if image_match:
                        blocks.append(f'<figure><img src="{esc(image_match.group(2))}" alt="{esc(image_match.group(1))}" loading="lazy"></figure>')
                        continue
                    if block.startswith("# "):
                        continue
                    if block.startswith("> "):
                        blocks.append(f'<blockquote><p>{esc(block[2:])}</p></blockquote>')
                    elif block.startswith(("- ", "* ")):
                        items = "".join(f'<li>{esc(line[2:])}</li>' for line in block.splitlines() if line.startswith(("- ", "* ")))
                        blocks.append(f"<ul>{items}</ul>")
                    else:
                        paragraph = " ".join(line.strip() for line in block.splitlines())
                        paragraph = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", esc(paragraph))
                        paragraph = re.sub(r"\*(.+?)\*", r"<em>\1</em>", paragraph)
                        blocks.append(f"<p>{paragraph}</p>")
                source = article.get("source") or ""
                source_link = f'<p class="dajia-source">原始来源：<a href="{esc(source)}" target="_blank" rel="noopener">查看原文出处 ↗</a></p>' if source.startswith("https://") else ""
                body = f'<article class="dajia-full-article"><p><a class="back-link" href="/dajia/">← 返回腾讯·大家文章目录</a></p><p class="eyebrow">TENCENT DAJIA · ARCHIVE</p><h1>{esc(title)}</h1><p class="dajia-byline">{esc(author)}　·　{esc(date)}</p><div class="dajia-content">{"".join(blocks)}</div>{source_link}</article>'
                schema = {"@context":"https://schema.org","@type":"Article","headline":title,"author":{"@type":"Person","name":author},"datePublished":date,"url":article_url,"inLanguage":"zh-CN"}
                target = OUT / "dajia" / "article" / str(article_index) / "index.html"
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(page(f"{title}｜腾讯·大家文章档案", excerpt(raw), article_url, body, schema), encoding="utf-8")
    shutil.copytree(DATA, OUT / "data")
    catalog = json.loads((DATA / "index.json").read_text(encoding="utf-8"))
    urls = [BASE + "/"]
    about_body = """
<section class="magazine-history">
<p class="eyebrow">HISTORY &amp; EDITORIAL TRANSITION</p>
<h1>《炎黄春秋》：创刊、办刊与编辑部变迁</h1>
<p class="history-lead">《炎黄春秋》创刊于1991年，是以历史记述、人物回忆与现实议题评论为主要内容的综合性月刊。理解这份刊物，需要区分刊名与出版物的延续、主管主办关系的变化，以及具体编辑团队和办刊自主权的变化。</p>
<h2>创刊与早期办刊</h2>
<p>《炎黄春秋》于1991年创刊，由萧克等推动创办。长期以来，刊物以近现代史、党史、军史、国史及重要人物与事件的回忆、考辨和评论为主要内容。杜导正等人曾长期参与杂志的经营与编辑工作，形成了后来常被称为“原编辑部”或“原班人马”的办刊团队。</p>
<h2>2014年：主管主办单位变更</h2>
<p>2014年，《炎黄春秋》的主管主办单位由中华炎黄文化研究会转为文化部所属的中国艺术研究院。时任主编吴思当时对媒体表示，这一调整属于主管主办单位变更，并称当时不会因此改变人员和编辑方针。2014年12月，双方签署协议；据杂志社此后公开声明及媒体报道，协议涉及编辑、人事和财务方面的自主安排。</p>
<h2>2016年7月：编辑部改组与分歧</h2>
<p>2016年7月，中国艺术研究院发布杂志社领导班子职务聘任通知，调整原有管理层并委派新的负责人。杜导正等原团队认为，此举单方面终止了双方此前的协议，侵犯了原杂志社在人员任命、稿件编发和财务方面的自主权；中国艺术研究院则以主管主办单位身份进行管理层调整。双方对协议效力和改组性质的理解并不一致。</p>
<p>2016年7月17日，杜导正签署、由原杂志社社委会作出的停刊声明称，原团队决定停刊，并声明此后任何人以《炎黄春秋》名义发行的出版物均与“本社”无关。这是原团队对编辑部改组作出的公开立场。此后，刊物仍以《炎黄春秋》之名继续出版，但编辑管理团队已发生更替。</p>
<h2>此后的刊物与原编辑部的关系</h2>
<p>因此，谈到2016年之后的《炎黄春秋》，应当把两个层面分开：一方面，刊名及期刊出版延续至今，现行主管主办机构中国艺术研究院的期刊介绍仍列有《炎黄春秋》，并公布现任社长张锋波、总编辑韩子勇等信息；另一方面，2016年改组后，原编辑团队已不再掌握该刊的编辑管理工作，原团队也曾明确声明与其后以该刊名义发行的出版物无关。不能仅凭刊名相同，就把改组前后的编辑团队、编辑决策和办刊立场视为完全连续或相同。</p>
<p>本页所说的“与原编辑部无关”，特指原团队在2016年停刊声明中表达的立场，以及此后编辑人员和管理权发生变化这一事实；它不是对期刊名称、刊号或出版主体法律关系作出的独立司法认定。</p>
<h2>本数字档案的收录范围</h2>
<p>本站目前整理的是1999—2010年部分历史期次，共134期、2716篇文章。它们属于上述历史阶段的文献资料，不代表2016年改组后的编辑部，也不代表现行刊物的编辑观点。阅读时请结合文章发表年代、作者身份和当时的历史语境加以判断。</p>
<h2>参考资料</h2>
<ul class="history-sources">
<li><a href="https://www.zgysyjy.org.cn/publishing_detail/48.html" target="_blank" rel="noopener">中国艺术研究院：《炎黄春秋》期刊介绍</a>（现行主管主办单位、现任负责人及办刊简介）。</li>
<li><a href="https://www.chinesepen.org/blog/archives/8938" target="_blank" rel="noopener">独立中文笔会： 《炎黄春秋》更换主管，划归文化部管辖</a>（2014年主管主办单位变更及当时主编回应）。</li>
<li><a href="https://www.voachinese.com/a/publisher-sacked-yanhuang-chunqiu-20160714/3418643.html" target="_blank" rel="noopener">美国之音：改革派杂志遭整肃 从此炎黄无春秋</a>（2016年改组及原杂志社声明）。</li>
<li><a href="https://bbcinsight.pages.dev/zhongwen/simp/china/2016/07/160719_yanhuangchunqiu_shut_down" target="_blank" rel="noopener">BBC中文：抗议当局强行改组《炎黄春秋》宣布停刊</a>（2016年原团队停刊声明及事件报道）。</li>
</ul>
<p class="history-caveat">说明：本页根据公开机构资料、当事方公开声明及媒体报道整理。涉及协议效力、改组合法性等争议事项，均以“当事方称”“声明认为”等方式呈现，不将单方主张写成已经由司法机关确认的事实。</p>
</section>
"""
    about_schema = {"@context":"https://schema.org","@type":"AboutPage","name":"《炎黄春秋》杂志沿革与编辑部变迁","url":BASE+"/about/","inLanguage":"zh-CN","description":"介绍《炎黄春秋》创刊、2014年主管主办单位变更、2016年编辑部改组及原编辑团队与此后刊物的关系。"}
    about_url = BASE + "/about/"
    about_target = OUT / "about" / "index.html"
    about_target.parent.mkdir(parents=True, exist_ok=True)
    about_target.write_text(page("《炎黄春秋》杂志沿革与编辑部变迁｜数字档案", "介绍《炎黄春秋》创刊以来的历史、2014年主管主办单位变更、2016年编辑部改组，以及此后刊物与原编辑团队的关系。", about_url, about_body, about_schema), encoding="utf-8")
    urls.append(about_url)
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
    print(f"Built {len(catalog['issues'])} issue pages and {len(urls)-len(catalog['issues'])-2} article pages.")

if __name__ == "__main__":
    main()
