const DATA_ROOT = "data/";
let catalog = null;
let activeYear = null;
const $ = (s) => document.querySelector(s);
const escapeHTML = (s="") => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const normalize = s => String(s || "").toLocaleLowerCase().replace(/\s+/g," ").trim();
function infer2009Author(title){
  const value=String(title||"").trim();
  if(value.includes("·")){
    const suffix=value.slice(value.lastIndexOf("·")+1).replace(/\s/g,"").trim();
    return /^[\u4e00-\u9fff]{2,12}$/.test(suffix) ? suffix : "";
  }
  const match=value.match(/\s+([\u4e00-\u9fff](?:\s*[\u4e00-\u9fff]){1,7})$/);
  if(!match) return "";
  const suffix=match[1].replace(/\s/g,"");
  return /^[\u4e00-\u9fff]{2,8}$/.test(suffix) ? suffix : "";
}

async function loadJSON(path){
  const response = await fetch(path);
  if(!response.ok) throw new Error("无法读取 " + path + "（HTTP " + response.status + "）");
  return response.json();
}
const HOT_TAG_CANDIDATES=[
  "毛泽东","邓小平","周恩来","胡耀邦","刘少奇","陈独秀","张学良","蒋介石","林彪","彭德怀",
  "大跃进","文化大革命","文革","反右","改革开放","民主","宪政","知识分子","辛亥革命","抗日战争",
  "张闻天","胡适","朱德","陈毅","右派","三年困难时期","人民公社","言论自由","政治体制改革","开国大典"
];
function renderHotTags(){
  const host=$("#hot-tags");
  if(!host) return;
  const counts=Object.fromEntries(HOT_TAG_CANDIDATES.map(tag=>[tag,0]));
  const seen=new Set();
  catalog.issues.forEach(issue=>{
    // 只统计标题，避免正文中的偶然提及影响热门程度。
    loadJSON(issue.path).then(data=>data.articles.forEach(article=>{
      if(!seen.has(article.id)){
        seen.add(article.id);
        const title=String(article.title||"");
        HOT_TAG_CANDIDATES.forEach(tag=>{if(title.includes(tag)) counts[tag]++;});
      }
    })).then(()=>{
      if(seen.size===catalog.article_count){
        const selected=HOT_TAG_CANDIDATES.map(tag=>({tag,count:counts[tag]})).filter(x=>x.count>0)
          .sort((a,b)=>b.count-a.count || a.tag.localeCompare(b.tag,"zh-CN")).slice(0,20);
        const max=selected[0]?.count||1, min=selected[selected.length-1]?.count||1;
        host.innerHTML=selected.map(({tag,count})=>{
          const level=max===min?3:Math.max(1,Math.min(5,Math.round(1+(count-min)/(max-min)*4)));
          return `<button type="button" class="hot-tag tag-size-${level}" data-tag="${escapeHTML(tag)}" title="${count} 篇文章标题提及">${escapeHTML(tag)}<small>${count}</small></button>`;
        }).join("");
      }
    }).catch(err=>{console.error("热门标签统计失败",err);});
  });
  host.addEventListener("click",e=>{
    const button=e.target.closest("[data-tag]");
    if(!button) return;
    $("#search-input").value=button.dataset.tag;
    $("#search-year").value="all";
    runSearch(button.dataset.tag,"all");
    $("#search").scrollIntoView({behavior:"smooth"});
  });
}
function setStats(){
  $("#stat-years").textContent = catalog.years.length + " 年";
  $("#stat-issues").textContent = catalog.issue_count.toLocaleString("zh-CN");
  $("#stat-articles").textContent = catalog.article_count.toLocaleString("zh-CN");
}
function renderYears(){
  const host=$("#year-list");
  host.innerHTML=catalog.years.map(y=>`<button class="year-button" data-year="${y.year}">${y.year} 年 <small>${y.issue_count} 期</small></button>`).join("");
  host.addEventListener("click",e=>{
    const btn=e.target.closest("[data-year]");
    if(btn) selectYear(Number(btn.dataset.year));
  });
  selectYear(catalog.years[0]?.year);
}
async function selectYear(year){
  activeYear=year;
  document.querySelectorAll(".year-button").forEach(b=>b.classList.toggle("active",Number(b.dataset.year)===year));
  const issues=catalog.issues.filter(i=>i.year===year).sort((a,b)=>a.issue-b.issue);
  const host=$("#issue-list");
  host.className="annual-directory";
  host.innerHTML='<p class="loading">正在整理 '+year+' 年各期文章目录…</p>';
  try{
    const editions=await Promise.all(issues.map(async issue=>({issue,data:await loadJSON(issue.path)})));
    if(activeYear!==year) return;
    host.innerHTML=`<div class="annual-directory-heading"><h3>${year} 年全年目录</h3><p>共 ${editions.length} 期 · ${editions.reduce((sum,item)=>sum+item.data.articles.length,0)} 篇文章。展开任一期，按标题选择感兴趣的文章。</p></div>`+
      editions.map(({issue,data})=>`<details class="annual-issue"><summary><strong>${year} 年第 ${issue.issue} 期</strong><span>${data.articles.length} 篇文章</span></summary><div class="annual-articles">${data.articles.map(article=>`<div class="annual-article"><a href="#article/${encodeURIComponent(article.id)}">${escapeHTML(article.title)}</a><small>${escapeHTML(article.author || ((year===2009 || year===2010) ? infer2009Author(article.title) : "") || "作者未标注")}</small></div>`).join("")}</div></details>`).join("");
    host.scrollIntoView({behavior:"smooth",block:"nearest"});
  }catch(err){
    if(activeYear===year) host.innerHTML='<p class="empty-state">年度目录暂时无法读取：'+escapeHTML(err.message)+'</p>';
  }
}
async function showIssue(key){
  const issue=catalog.issues.find(i=>i.path.endsWith(key+".json"));
  if(!issue) return showMessage("没有找到这期期刊。");
  try{
    const data=await loadJSON(issue.path);
    $("#reader").hidden=false;
    $("#reader-content").innerHTML=`<a class="back-link" href="#archive">← 返回期刊目录</a><h2 class="reader-title">${escapeHTML(data.title)}</h2><p class="muted">本期文章目录 · 共 ${data.article_count} 篇，点击标题即可阅读</p><div class="article-list">${data.articles.map(a=>`<div class="article-row"><a href="#article/${encodeURIComponent(a.id)}">${escapeHTML(a.title)}</a><small>${escapeHTML(a.author || ((issue.year===2009 || issue.year===2010) ? infer2009Author(a.title) : "") || "作者未标注")}</small></div>`).join("")}</div>`;
    $("#reader").scrollIntoView({behavior:"smooth"});
  }catch(err){showMessage(err.message);}
}
let authorIndexPromise = null;
async function findAuthorArticles(author,currentId){
  if(!author) return [];
  if(!authorIndexPromise){
    authorIndexPromise=Promise.all(catalog.years.map(y=>loadJSON(y.search_path))).then(shards=>shards.flat());
  }
  const articles=await authorIndexPromise;
  return articles.filter(a=>{const itemAuthor=a.author || ((a.year===2009 || a.year===2010) ? infer2009Author(a.title) : "");return a.id!==currentId && String(itemAuthor).trim()===author.trim();})
    .sort((a,b)=>a.year-b.year || a.issue-b.issue);
}
async function renderAuthorArticles(author,currentId){
  const host=$("#author-articles");
  if(!host || !author) return;
  try{
    const matches=await findAuthorArticles(author,currentId);
    host.innerHTML=matches.length
      ? `<h2>作者其他文章</h2><ul>${matches.map(a=>`<li><a href="#article/${encodeURIComponent(a.id)}">${escapeHTML(a.title)}</a><small>${a.year} 年第 ${a.issue} 期</small></li>`).join("")}</ul>`
      : '<p class="muted">暂未找到这位作者的其他文章。</p>';
  }catch(err){
    host.innerHTML='<p class="muted">作者文章列表暂时无法读取。</p>';
    console.error(err);
  }
}
async function showArticle(id){
  const issue=catalog.issues.find(i=>i.year===Number(id.slice(0,4)) && i.issue===Number(id.slice(5,7)));
  if(!issue) return showMessage("没有找到这篇文章。");
  try{
    const data=await loadJSON(issue.path);
    const article=data.articles.find(a=>a.id===id);
    if(!article) return showMessage("没有找到这篇文章。");
    const paragraphs=String(article.content||"").split(/\n+/).filter(Boolean).map(p=>"<p>"+escapeHTML(p)+"</p>").join("");
    $("#reader").hidden=false;
    $("#reader-content").innerHTML=`<a class="back-link" href="#issue/${id.slice(0,4)}-${id.slice(5,7)}">← 返回本期目录</a><article class="article-body"><h1>${escapeHTML(article.title)}</h1><div class="byline">${escapeHTML(data.title)}　·　${escapeHTML(article.author || ((Number(id.slice(0,4))===2009 || Number(id.slice(0,4))===2010) ? infer2009Author(article.title) : "") || "作者未标注")}</div>${paragraphs}</article>${article.author ? `<section class="author-articles" id="author-articles"><p class="loading">正在查找作者的其他文章…</p></section>` : ""}`;
    if(article.author) renderAuthorArticles(String(article.author).trim(),id);
    $("#reader").scrollIntoView({behavior:"smooth"});
  }catch(err){showMessage(err.message);}
}
function showMessage(message){
  $("#reader").hidden=false;
  $("#reader-content").innerHTML=`<a class="back-link" href="#archive">← 返回目录</a><p class="empty-state">${escapeHTML(message)}</p>`;
}
async function runSearch(query,yearFilter="all"){
  const host=$("#search-results");
  // 连续词组按原样匹配；空格分隔的多个关键词按 AND 关系匹配。
  const q=normalize(query);
  const terms=q.split(" ").filter(Boolean);
  if(!terms.length){host.innerHTML="";return;}
  host.innerHTML='<p class="loading">正在检索全文，请稍候…</p>';
  const years=yearFilter==="all"?catalog.years:catalog.years.filter(y=>String(y.year)===yearFilter);
  try{
    const shards=await Promise.all(years.map(y=>loadJSON(y.search_path)));
    const results=[];
    for(const shard of shards){
      for(const item of shard){
        const displayAuthor=item.author || ((item.year===2009 || item.year===2010) ? infer2009Author(item.title) : "");
        const title=normalize(item.title), author=normalize(displayAuthor), body=normalize(item.text);
        // 关键词可以分别出现在标题、作者或正文中，不要求原文也包含输入空格。
        const searchable=title+" "+author+" "+body;
        if(terms.every(term=>searchable.includes(term))){
          const source=String(item.text||"");
          const bodyTerm=terms.find(term=>normalize(source).includes(term));
          const at=bodyTerm?normalize(source).indexOf(bodyTerm):-1;
          const start=Math.max(0,at-55);
          const snippet=at>=0?source.slice(start,Math.min(source.length,at+bodyTerm.length+105)):source.slice(0,150);
          results.push({...item,author:displayAuthor,snippet});
        }
      }
    }
    results.sort((a,b)=>(normalize(b.title).includes(q)?1:0)-(normalize(a.title).includes(q)?1:0));
    host.innerHTML=`<p class="result-count">检索“${escapeHTML(query)}”：找到 ${results.length} 篇文章</p>`+
      (results.length?results.slice(0,250).map(r=>`<article class="result-item"><h3><a href="#article/${encodeURIComponent(r.id)}">${escapeHTML(r.title)}</a></h3><div class="result-meta">${r.year} 年第 ${r.issue} 期　·　${escapeHTML(r.author||"作者未标注")}</div><p class="result-snippet">${escapeHTML(r.snippet)}…</p></article>`).join(""):'<p class="empty-state">没有找到匹配文章，试试更短的关键词。</p>')+
      (results.length>250?'<p class="muted">仅显示前 250 条，请缩小检索范围。</p>':"");
  }catch(err){host.innerHTML=`<p class="empty-state">${escapeHTML(err.message)}。请确认 data/search-YYYY.json 数据文件已上传。</p>`;}
}
let featuredItems = null;
let featuredShown = new Set();
let currentFeatured = [];
async function renderFeatured(){
  const host=$("#featured-list");
  try{
    if(!featuredItems) featuredItems=await loadJSON(DATA_ROOT+"featured.json");
    let pool=featuredItems.filter(a=>!featuredShown.has(a.id));
    if(pool.length<5){
      const currentIds=new Set(currentFeatured.map(a=>a.id));
      featuredShown=new Set([...featuredShown].filter(id=>currentIds.has(id)));
      pool=featuredItems.filter(a=>!featuredShown.has(a.id));
    }
    const shuffled=[...pool];
    for(let i=shuffled.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];
    }
    currentFeatured=shuffled.slice(0,5);
    currentFeatured.forEach(a=>featuredShown.add(a.id));
    host.innerHTML=currentFeatured.map((a,i)=>`<article class="featured-card">
      <div class="featured-number">0${i+1}</div>
      <h3><a href="#article/${encodeURIComponent(a.id)}">${escapeHTML(a.title)}</a></h3>
      <div class="featured-meta">${a.year} 年第 ${a.issue} 期　·　${escapeHTML(a.author||"作者未标注")}</div>
      <p>${escapeHTML(a.summary)}</p>
      <a class="featured-read" href="#article/${encodeURIComponent(a.id)}">阅读全文 →</a>
    </article>`).join("");
  }catch(err){host.innerHTML='<p class="empty-state">精选文章暂时无法读取。</p>';console.error(err);}
}
function route(){
  const hash=decodeURIComponent(location.hash||"#");
  const reader=$("#reader");
  if(hash.startsWith("#issue/")){showIssue(hash.slice(7));return;}
  if(hash.startsWith("#article/")){showArticle(hash.slice(9));return;}
  reader.hidden=true;
  if(hash==="#search") $("#search-input").focus({preventScroll:true});
}
async function init(){
  try{
    catalog=await loadJSON(DATA_ROOT+"index.json");
    setStats();renderYears();renderFeatured();renderHotTags();
    $("#featured-refresh").addEventListener("click",renderFeatured);
    const yearSelect=$("#search-year");
    catalog.years.forEach(y=>yearSelect.insertAdjacentHTML("beforeend",`<option value="${y.year}">${y.year} 年</option>`));
    $("#search-form").addEventListener("submit",e=>{e.preventDefault();runSearch($("#search-input").value,$("#search-year").value);});
    $("#search-year").addEventListener("change",()=>{if($("#search-input").value.trim())runSearch($("#search-input").value,$("#search-year").value);});
    window.addEventListener("hashchange",route);route();
  }catch(err){
    $("#year-list").innerHTML='<p class="empty-state">网站程序已就绪，但尚未找到馆藏数据。请将解析数据包中的 data/ 文件夹上传到仓库根目录下的 data/ 文件夹，然后刷新页面。</p>';
    $("#stat-years").textContent="待导入";$("#stat-issues").textContent="待导入";$("#stat-articles").textContent="待导入";
    console.error(err);
  }
}
document.addEventListener("DOMContentLoaded",init);