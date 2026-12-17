const DATA_ROOT = "data/";
let catalog = null;
let activeYear = null;
const $ = (s) => document.querySelector(s);
const escapeHTML = (s="") => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const normalize = s => String(s || "").toLocaleLowerCase().replace(/\s+/g," ").trim();
function infer2009Author(title){
  const value=String(title||"").trim();
  const separator=value.lastIndexOf("·");
  if(separator===-1) return "作者未标注";
  const author=value.slice(separator+1).trim();
  return author || "作者未标注";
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
async function renderHotTags(){
  const host=$("#hot-tags");
  if(!host) return;
  try{
    // 按年度读取检索索引，只需 12 个请求；统计范围仅限文章标题。
    const shards=await Promise.all(catalog.years.map(year=>loadJSON(year.search_path)));
    const articles=shards.flat();
    const selected=HOT_TAG_CANDIDATES.map(tag=>({tag,count:articles.reduce((n,item)=>n+(String(item.title||"").includes(tag)?1:0),0)}))
      .filter(item=>item.count>0)
      .sort((a,b)=>b.count-a.count || a.tag.localeCompare(b.tag,"zh-CN")).slice(0,20);
    const max=selected[0]?.count||1, min=selected[selected.length-1]?.count||1;
    host.innerHTML=selected.map(({tag,count})=>{
      const level=max===min?3:Math.max(1,Math.min(5,Math.round(1+(count-min)/(max-min)*4)));
      return `<button type="button" class="hot-tag tag-size-${level}" data-tag="${escapeHTML(tag)}" title="${count} 篇文章标题提及">${escapeHTML(tag)}<small>${count}</small></button>`;
    }).join("");
  }catch(err){
    host.innerHTML='<p class="empty-state">热门标签暂时无法读取。</p>';
    console.error("热门标签统计失败",err);
  }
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
const READER_PREF_KEY = "yhc-reader-preferences";
const READER_PROGRESS_KEY = "yhc-reader-progress";
let progressSaveTimer = null;

function getReaderPreferences(){
  try{return JSON.parse(localStorage.getItem(READER_PREF_KEY)||"{}");}
  catch{return {};}
}
function applyReaderPreferences(){
  const prefs=getReaderPreferences();
  const body=$(".article-body");
  if(!body) return;
  const fontSize=Math.min(24,Math.max(14,Number(prefs.fontSize)||16));
  const lineHeight=Math.min(2.8,Math.max(1.6,Number(prefs.lineHeight)||2.15));
  body.style.setProperty("--reader-font-size",fontSize+"px");
  body.style.setProperty("--reader-line-height",lineHeight);
  $("#reader-font-value").textContent=fontSize+"px";
  $("#reader-line-value").textContent=lineHeight.toFixed(2);
  $("#reader-night-toggle").setAttribute("aria-pressed",String(Boolean(prefs.night)));
  $("#reader-night-toggle").textContent=prefs.night?"☀ 日间模式":"☾ 夜间模式";
  body.classList.toggle("reader-night",Boolean(prefs.night));
}
function saveReaderPreferences(prefs){
  try{localStorage.setItem(READER_PREF_KEY,JSON.stringify(prefs));}catch(e){}
  applyReaderPreferences();
}
function getProgressMap(){
  try{return JSON.parse(localStorage.getItem(READER_PROGRESS_KEY)||"{}");}
  catch{return {};}
}
function saveArticleProgress(id){
  const body=$(".article-body");
  if(!body || !id) return;
  const max=Math.max(1,document.documentElement.scrollHeight-window.innerHeight);
  const percent=Math.max(0,Math.min(100,Math.round(window.scrollY/max*100)));
  const map=getProgressMap();
  map[id]={percent,updatedAt:Date.now()};
  try{localStorage.setItem(READER_PROGRESS_KEY,JSON.stringify(map));}catch(e){}
  const bar=$("#reader-progress-fill");
  const label=$("#reader-progress-label");
  if(bar) bar.style.width=percent+"%";
  if(label) label.textContent="阅读进度 "+percent+"%";
}
function restoreArticleProgress(id){
  const saved=getProgressMap()[id];
  const prompt=$("#reader-resume");
  if(!saved || saved.percent<5 || saved.percent>95 || !prompt) return;
  prompt.hidden=false;
  prompt.querySelector("button").addEventListener("click",()=>{
    const max=Math.max(1,document.documentElement.scrollHeight-window.innerHeight);
    window.scrollTo({top:max*saved.percent/100,behavior:"smooth"});
    prompt.hidden=true;
  },{once:true});
}
function bindReaderControls(id){
  const prefs=getReaderPreferences();
  $("#reader-font-decrease").addEventListener("click",()=>{
    const p=getReaderPreferences();p.fontSize=Math.max(14,(Number(p.fontSize)||16)-1);saveReaderPreferences(p);
  });
  $("#reader-font-increase").addEventListener("click",()=>{
    const p=getReaderPreferences();p.fontSize=Math.min(24,(Number(p.fontSize)||16)+1);saveReaderPreferences(p);
  });
  $("#reader-line-decrease").addEventListener("click",()=>{
    const p=getReaderPreferences();p.lineHeight=Math.max(1.6,Math.round(((Number(p.lineHeight)||2.15)-.1)*100)/100);saveReaderPreferences(p);
  });
  $("#reader-line-increase").addEventListener("click",()=>{
    const p=getReaderPreferences();p.lineHeight=Math.min(2.8,Math.round(((Number(p.lineHeight)||2.15)+.1)*100)/100);saveReaderPreferences(p);
  });
  $("#reader-night-toggle").addEventListener("click",()=>{
    const p=getReaderPreferences();p.night=!p.night;saveReaderPreferences(p);
  });
  applyReaderPreferences();
  const update=()=>saveArticleProgress(id);
  window.removeEventListener("scroll",window.__yhcReaderScrollHandler);
  window.__yhcReaderScrollHandler=()=>{
    if(progressSaveTimer) return;
    progressSaveTimer=setTimeout(()=>{progressSaveTimer=null;update();},250);
  };
  window.addEventListener("scroll",window.__yhcReaderScrollHandler,{passive:true});
  window.addEventListener("pagehide",update,{once:true});
  requestAnimationFrame(()=>{update();restoreArticleProgress(id);});
}
async function showArticle(id){
  const issue=catalog.issues.find(i=>i.year===Number(id.slice(0,4)) && i.issue===Number(id.slice(5,7)));
  if(!issue) return showMessage("没有找到这篇文章。");
  try{
    const data=await loadJSON(issue.path);
    const articleIndex=data.articles.findIndex(a=>a.id===id);
    const article=data.articles[articleIndex];
    if(!article) return showMessage("没有找到这篇文章。");
    const author=article.author || ((issue.year===2009 || issue.year===2010) ? infer2009Author(article.title) : "") || "作者未标注";
    const previous=data.articles[articleIndex-1];
    const next=data.articles[articleIndex+1];
    const paragraphs=String(article.content||"").split(/\n+/).filter(Boolean).map(p=>"<p>"+escapeHTML(p)+"</p>").join("");
    $("#reader").hidden=false;
    $("#reader-content").innerHTML=`<a class="back-link" href="#issue/${id.slice(0,4)}-${id.slice(5,7)}">← 返回本期目录</a>
      <div class="reader-toolbar" aria-label="阅读设置">
        <div class="reader-control-group"><span>字体</span><button type="button" id="reader-font-decrease" aria-label="减小字体">A−</button><output id="reader-font-value">16px</output><button type="button" id="reader-font-increase" aria-label="增大字体">A+</button></div>
        <div class="reader-control-group"><span>行距</span><button type="button" id="reader-line-decrease" aria-label="缩小行距">−</button><output id="reader-line-value">2.15</output><button type="button" id="reader-line-increase" aria-label="增大行距">＋</button></div>
        <button type="button" class="reader-night-button" id="reader-night-toggle" aria-pressed="false">☾ 夜间模式</button>
      </div>
      <div class="reader-progress" role="progressbar" aria-label="文章阅读进度" aria-valuemin="0" aria-valuemax="100"><span id="reader-progress-fill"></span></div>
      <p class="reader-progress-label" id="reader-progress-label">阅读进度 0%</p>
      <p class="reader-resume" id="reader-resume" hidden>检测到上次阅读位置。<button type="button">继续上次阅读</button></p>
      <article class="article-body"><h1>${escapeHTML(article.title)}</h1><div class="byline">${escapeHTML(data.title)}　·　${escapeHTML(author)}</div>${paragraphs}</article>
      <nav class="article-navigation" aria-label="文章导航">
        ${previous?'<a href="#article/'+encodeURIComponent(previous.id)+'">← 上一篇：'+escapeHTML(previous.title)+'</a>':'<span class="muted">已经是本期第一篇</span>'}
        ${next?'<a href="#article/'+encodeURIComponent(next.id)+'">下一篇：'+escapeHTML(next.title)+' →</a>':'<span class="muted">已经是本期最后一篇</span>'}
      </nav>
      ${article.author ? '<section class="author-articles" id="author-articles"><p class="loading">正在查找作者的其他文章…</p></section>' : ""}`;
    bindReaderControls(id);
    if(article.author) renderAuthorArticles(String(article.author).trim(),id);
    $("#reader").scrollIntoView({behavior:"smooth"});
  }catch(err){showMessage(err.message);}
}
function showMessage(message){
  $("#reader").hidden=false;
  $("#reader-content").innerHTML=`<a class="back-link" href="#archive">← 返回目录</a><p class="empty-state">${escapeHTML(message)}</p>`;
}
// Full-text search powered by MiniSearch. The source shards are fetched once and reused.
let searchIndexPromise = null;
let searchDocuments = new Map();
let searchState = { results: [], page: 1, query: "" };
const SEARCH_PAGE_SIZE = 20;

function tokenizeChinese(text) {
  const chunks = String(text || "").toLocaleLowerCase().match(/[㐀-鿿]+|[a-z0-9]+/gi) || [];
  const tokens = [];
  for (const chunk of chunks) {
    if (/^[㐀-鿿]+$/.test(chunk)) {
      if (chunk.length === 1) tokens.push(chunk);
      else {
        for (let i = 0; i < chunk.length - 1; i++) tokens.push(chunk.slice(i, i + 2));
      }
    } else {
      tokens.push(chunk);
    }
  }
  return tokens;
}

async function initializeSearchIndex() {
  if (searchIndexPromise) return searchIndexPromise;
  searchIndexPromise = (async () => {
    if (!window.MiniSearch) throw new Error("全文检索组件加载失败，请刷新页面或稍后重试。");
    const shards = await Promise.all(catalog.years.map(year => loadJSON(year.search_path)));
    const documents = [];
    for (const shard of shards) {
      for (const item of shard) {
        const year = Number(item.year);
        const author = item.author || ((year === 2009 || year === 2010) ? infer2009Author(item.title) : "");
        const doc = {
          id: String(item.id),
          title: String(item.title || ""),
          author: String(author || ""),
          year,
          issue: Number(item.issue || 0),
          text: String(item.text || ""),
          path: String(item.path || "")
        };
        documents.push({
          id: doc.id,
          title: doc.title,
          author: doc.author,
          text: doc.text,
          year: doc.year,
          issue: doc.issue
        });
        searchDocuments.set(doc.id, doc);
      }
    }
    const engine = new window.MiniSearch({
      fields: ["title", "author", "text"],
      storeFields: ["title", "author", "year", "issue"],
      tokenize: tokenizeChinese,
      searchOptions: { boost: { title: 5, author: 3, text: 1 }, combineWith: "AND" }
    });
    engine.addAll(documents);
    return engine;
  })();
  try {
    return await searchIndexPromise;
  } catch (error) {
    searchIndexPromise = null;
    searchDocuments.clear();
    throw error;
  }
}

function highlightText(text, query) {
  const value = String(text || "");
  const terms = String(query || "").split(" ").filter(Boolean).sort((a, b) => b.length - a.length);
  if (!terms.length) return escapeHTML(value);
  const lower = value.toLocaleLowerCase();
  let output = "", cursor = 0;
  while (cursor < value.length) {
    let bestAt = -1, bestTerm = "";
    for (const term of terms) {
      const at = lower.indexOf(term.toLocaleLowerCase(), cursor);
      if (at >= 0 && (bestAt < 0 || at < bestAt || (at === bestAt && term.length > bestTerm.length))) {
        bestAt = at;
        bestTerm = term;
      }
    }
    if (bestAt < 0) break;
    output += escapeHTML(value.slice(cursor, bestAt));
    output += "<mark>" + escapeHTML(value.slice(bestAt, bestAt + bestTerm.length)) + "</mark>";
    cursor = bestAt + bestTerm.length;
  }
  return output + escapeHTML(value.slice(cursor));
}

function makeSnippet(text, query) {
  const source = String(text || "");
  const terms = String(query || "").split(" ").filter(Boolean).sort((a, b) => b.length - a.length);
  let at = -1, matched = "";
  for (const term of terms) {
    const found = source.toLocaleLowerCase().indexOf(term.toLocaleLowerCase());
    if (found >= 0 && (at < 0 || found < at)) { at = found; matched = term; }
  }
  if (at < 0) {
    const tokens = tokenizeChinese(query);
    for (const token of tokens) {
      const found = source.toLocaleLowerCase().indexOf(token.toLocaleLowerCase());
      if (found >= 0 && (at < 0 || found < at)) { at = found; matched = token; }
    }
  }
  const start = at < 0 ? 0 : Math.max(0, at - 65);
  const end = at < 0 ? Math.min(source.length, 170) : Math.min(source.length, at + Math.max(matched.length, 2) + 110);
  return { text: source.slice(start, end), prefix: start > 0, suffix: end < source.length };
}

function renderSearchPage() {
  const host = $("#search-results");
  const results = searchState.results;
  const total = results.length;
  const pages = Math.max(1, Math.ceil(total / SEARCH_PAGE_SIZE));
  searchState.page = Math.min(Math.max(1, searchState.page), pages);
  const start = (searchState.page - 1) * SEARCH_PAGE_SIZE;
  const visible = results.slice(start, start + SEARCH_PAGE_SIZE);
  const heading = `<p class="result-count">检索“${escapeHTML(searchState.query)}”：找到 ${total} 篇文章 · 第 ${searchState.page}/${pages} 页</p>`;
  const items = visible.map(result => {
    const doc = searchDocuments.get(String(result.id));
    if (!doc) return "";
    const snippet = makeSnippet(doc.text, searchState.query);
    return `<article class="result-item">
      <h3><a href="#article/${encodeURIComponent(doc.id)}">${escapeHTML(doc.title)}</a></h3>
      <div class="result-meta">${doc.year} 年第 ${doc.issue} 期　·　${escapeHTML(doc.author || "作者未标注")}　·　相关度 ${Number(result.score || 0).toFixed(2)}</div>
      <p class="result-snippet">${snippet.prefix ? "…" : ""}${highlightText(snippet.text, searchState.query)}${snippet.suffix ? "…" : ""}</p>
    </article>`;
  }).join("");
  const pager = total > SEARCH_PAGE_SIZE ? `<nav class="search-pagination" aria-label="搜索结果分页">
    <button type="button" data-search-page="${searchState.page - 1}" ${searchState.page === 1 ? "disabled" : ""}>上一页</button>
    <span>第 ${searchState.page} / ${pages} 页</span>
    <button type="button" data-search-page="${searchState.page + 1}" ${searchState.page === pages ? "disabled" : ""}>下一页</button>
  </nav>` : "";
  host.innerHTML = heading + (total ? items + pager : '<p class="empty-state">没有找到匹配文章，试试更短的关键词或取消精确短语选项。</p>');
}

async function runSearch(query, yearFilter = "all") {
  const host = $("#search-results");
  const q = normalize(query);
  if (!q) { host.innerHTML = ""; searchState = { results: [], page: 1, query: "" }; return; }
  if (!window.MiniSearch) {
    host.innerHTML = '<p class="empty-state">全文检索组件暂时无法加载，请刷新页面后重试。</p>';
    return;
  }
  host.innerHTML = '<p class="loading">正在建立检索索引并搜索馆藏，请稍候…</p>';
  try {
    const engine = await initializeSearchIndex();
    const authorFilter = normalize($("#search-author")?.value || "");
    const exactPhrase = Boolean($("#search-exact")?.checked);
    const tokens = tokenizeChinese(q);
    if (!tokens.length) { host.innerHTML = '<p class="empty-state">请输入有效的检索关键词。</p>'; return; }
    const results = engine.search(q, {
      boost: { title: 5, author: 3, text: 1 },
      combineWith: "AND",
      prefix: true
    }).filter(result => {
      const doc = searchDocuments.get(String(result.id));
      if (!doc) return false;
      if (yearFilter !== "all" && String(doc.year) !== String(yearFilter)) return false;
      if (authorFilter && !normalize(doc.author).includes(authorFilter)) return false;
      if (exactPhrase) {
        const allText = normalize(doc.title + " " + doc.author + " " + doc.text);
        if (!allText.includes(q)) return false;
      }
      return true;
    });
    searchState = { results, page: 1, query };
    renderSearchPage();
  } catch (err) {
    host.innerHTML = `<p class="empty-state">${escapeHTML(err.message || "检索失败")}。请确认馆藏数据文件可正常访问。</p>`;
    console.error("全文检索失败", err);
  }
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
    $("#search-author")?.addEventListener("change",()=>{if($("#search-input").value.trim())runSearch($("#search-input").value,$("#search-year").value);});
    $("#search-exact")?.addEventListener("change",()=>{if($("#search-input").value.trim())runSearch($("#search-input").value,$("#search-year").value);});
    $("#search-results").addEventListener("click",e=>{const button=e.target.closest("[data-search-page]");if(!button || button.disabled)return;searchState.page=Number(button.dataset.searchPage);renderSearchPage();});
    window.addEventListener("hashchange",route);route();
  }catch(err){
    $("#year-list").innerHTML='<p class="empty-state">网站程序已就绪，但尚未找到馆藏数据。请将解析数据包中的 data/ 文件夹上传到仓库根目录下的 data/ 文件夹，然后刷新页面。</p>';
    $("#stat-years").textContent="待导入";$("#stat-issues").textContent="待导入";$("#stat-articles").textContent="待导入";
    console.error(err);
  }
}
document.addEventListener("DOMContentLoaded",init);