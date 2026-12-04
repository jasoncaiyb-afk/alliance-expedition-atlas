'use strict';
const $ = (s, root=document) => root.querySelector(s);
const app = $('#app'), modal = $('#modal');
const groups = ['routes','quests','dungeons','loot','gear'];
const titles = {home:'总览',routes:'练级路线',dungeons:'五人副本',maps:'副本地图',gear:'装备提升',talents:'天赋模拟器',checklist:'满级前后必做',sources:'资料来源'};
const labels = {name:'名称',id:'编号',zone:'地图',min:'起始等级',max:'结束等级',level:'等级',start:'接取',end:'交付',objective:'完成目标',prereq:'前置条件',reward:'奖励',classes:'职业',roles:'职责',source:'资料链接',summary:'说明',extra:'补漏任务',pendingCondition:'接取待核',steps:'路线步骤',dungeon:'副本',boss:'掉落来源',category:'分类',slot:'部位',use:'用途或属性',location:'获取地点',sourceType:'获取途径',benefit:'提升',cost:'代价',quality:'品质',itemId:'物品编号',equipLevel:'装备需求等级',priority:'获取顺序',evidence:'掉落依据',bind:'绑定类型',itemLevel:'物品等级'};
const fieldSets={quests:['name','zone','min','level','start','end','objective','prereq','reward','classes','extra','source'],loot:['name','dungeon','boss','category','slot','quality','level','classes','roles','use','source'],routes:['name','min','max','zone','summary','steps','source'],dungeons:['name','min','max','zone','summary','source'],gear:['name','level','classes','roles','sourceType','location','benefit','cost','slot','quality','source']};
const portraits={map:'<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16 M15 5v16"/>',keep:'<path d="M3 21V7h3v3h3V4h6v6h3V7h3v14z M9 21v-4a3 3 0 0 1 6 0v4"/>',bag:'<path d="M5 10h14l1 11H4z M8 10V7a4 4 0 0 1 8 0v3"/>',flag:'<path d="M5 22V3m0 1c5-4 9 4 15 0v10c-6 4-10-4-15 0"/>',search:'<circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/>',check:'<path d="m3 12 5 5L20 5"/>'};
portraits.atlas='<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v5m0 7v3 M15 6v4m0 6v5"/><path d="m6 13 3-2 4 3 5-4"/>';
function icon(name){return '<i aria-hidden="true"><svg viewBox="0 0 24 24">'+(portraits[name]||'')+'</svg></i>'}
document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
const sizePreference = 'alliance-atlas/large-text/v1';
const sizeButton = $('#large-text');
function applyTextSize(large) {
  document.documentElement.classList.toggle('large-text', large);
  sizeButton.setAttribute('aria-pressed', String(large));
}
try { applyTextSize(localStorage.getItem(sizePreference) === '1'); } catch {}
sizeButton.onclick = () => {
  const large = sizeButton.getAttribute('aria-pressed') !== 'true';
  applyTextSize(large);
  try { localStorage.setItem(sizePreference, large ? '1' : '0'); } catch {}
};
// The organizer updates the shared level in index.html when the player reports it.
const levelNotice = $('#level-notice');
if (levelNotice && Number(levelNotice.dataset.level) < 60) levelNotice.hidden = false;
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const str=s=>Array.isArray(s)?s.join('、'):String(s??'');
const displayName = row => row.aliases?.length ? row.name + '（' + row.aliases.join('、') + '）' : row.name;
const contains=(s,q)=>str(s).toLowerCase().includes(q.toLowerCase());
const safeUrl=s=>{try{let u=new URL(s);return ['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''}};
const source=(url,txt='查资料')=>safeUrl(url)?'<a class="source" href="'+esc(safeUrl(url))+'" target="_blank" rel="noopener noreferrer">'+esc(txt==='查资料'&&String(url).includes('wuxianwow.com/')?'无限图鉴 wuxianwow.com':txt)+'</a>':'';
const href=(type,id='')=>'#'+type+(id?'/'+encodeURIComponent(String(id)):'');
const val=(s)=>s===undefined||s===null||s===''?'':esc(str(s));
const range=r=>r.min&&r.max&&r.min!==r.max?r.min+'–'+r.max:r.min||r.max||'—';
let localPreview=false, mapAssetRoot='', mapLoadError=false;
let base,db,state,owner=false,authenticated=false,editMode=false,revision=null,changes={},filter={},page=1,done={},index={},allQuests=[],current,readError=false;
const storeKey='alliance-atlas/quests/v1:' + new URL('./', document.baseURI).pathname;
const milestoneKey = 'alliance-atlas/milestones/v1';
let milestones = {};
function readMilestones(raw) {
  const values = JSON.parse(raw || '{}');
  return values && typeof values === 'object' && !Array.isArray(values) ? values : {};
}
try { milestones = readMilestones(localStorage.getItem(milestoneKey)); } catch { readError=true; }
const dungeonsByQuest = new Map();
try{done=JSON.parse(localStorage.getItem(storeKey)||'{}')||{}}catch{readError=true}
function notify(t){let n=$('#toast');n.textContent=t;n.style.display='block';clearTimeout(notify.t);notify.t=setTimeout(()=>n.style.display='none',3600)}
function modalOpen(title,body){$('#dialog-title').textContent=title;$('#dialog-body').innerHTML=body;if(!modal.open)modal.showModal()}
$('#close').onclick=()=>modal.close();modal.onclick=e=>{if(e.target===modal)modal.close()};
function overlay(){
 db=Object.fromEntries(groups.map(group=>[group,base[group].map(row=>({...row,id:String(row.id)}))]));
 const originalDungeonIds=new Map(db.dungeons.map(dungeon=>[dungeon.name,dungeon.id]));
 const questsById=new Map(db.quests.map(quest=>[quest.id,quest]));
 for(const dungeon of db.dungeons){
   dungeon.quests=(dungeon.quests||[]).map(quest=>{
     if(typeof quest!=='object')return String(quest);
     const id=String(quest.id), previous=questsById.get(id);
     questsById.set(id,{...previous,...quest,id,zone:previous?.zone||quest.zone||dungeon.name});
     return id;
   });
 }
 db.quests=[...questsById.values()];
 for(const group of groups){
   const rows=new Map(db[group].map(row=>[row.id,row]));
   for(const [id,patch] of Object.entries(changes[group]||{})){
     const original=rows.get(id);
     if(original||patch.name)rows.set(id,{...original,...patch,id});
   }
   db[group]=[...rows.values()];
   index[group]=rows;
 }
 db.routes.sort((a,b)=>Number(a.min||0)-Number(b.min||0)||Number(a.max||60)-Number(b.max||60));
 const currentDungeonIds=new Map(db.dungeons.map(dungeon=>[dungeon.name,dungeon.id]));
 for(const row of db.loot){
   const patch=changes.loot?.[row.id];
   // Old patches identify a move by name; newer patches carry the destination ID.
   const oldMove=patch?.dungeon && !patch.dungeonId
     ? currentDungeonIds.get(patch.dungeon)||originalDungeonIds.get(patch.dungeon) : undefined;
   row.dungeonId=String(oldMove||row.dungeonId||originalDungeonIds.get(row.dungeon)||currentDungeonIds.get(row.dungeon)||'');
   const parent=index.dungeons.get(row.dungeonId);
   if(parent)row.dungeon=parent.name;
 }
 for(const dungeon of db.dungeons)dungeon.quests=[...new Set((dungeon.quests||[]).map(String))];
 allQuests=db.quests;
 indexChains();
 indexQuestRelations();
 for(const quest of allQuests){
   for(const id of new Set([quest.parent,...(quest.parents||[])].filter(Boolean).map(String))){
     const dungeon=index.dungeons.get(id);
     if(dungeon&&!dungeon.quests.includes(quest.id))dungeon.quests.push(quest.id);
   }
 }
 dungeonsByQuest.clear();
 for(const dungeon of db.dungeons) {
   for(const id of dungeon.quests) {
     if(!dungeonsByQuest.has(id)) dungeonsByQuest.set(id,[]);
     dungeonsByQuest.get(id).push(dungeon);
   }
 }
}
function groupLink(g,id){if(g==='quests')return questHref(id);if(g==='loot'||g==='gear')return href('item',g+':'+id);return href(g==='routes'?'route':'dungeon',id)}
function readGuidePath(path) {
  const [view, ...parts] = path.split('/');
  try { return {view:view || 'home', id:decodeURIComponent(parts.join('/'))}; }
  catch { return {view:'missing', id:''}; }
}
function questParent(path, stop) {
  const {view,id} = readGuidePath(path);
  if (view==='route' || view==='dungeon') {
    const section = view==='route'?'routes':'dungeons';
    const record = index[section].get(id);
    if (!record) return null;
    const validStop = view === 'route' && /^\d+$/.test(stop) && Number(stop) < (record.steps || []).length;
    return {hash:href(view,id), section, name:displayName(record), stop:validStop ? Number(stop) : null};
  }
  if (view==='checklist' && (!id || base.checklist.some(row=>String(row.id)===id))) return {hash:href(view,id),section:view,name:titles[view],stop:null};
  if (!id && ['routes','dungeons','maps','gear'].includes(view)) return {hash:href(view), section:view, name:titles[view], stop:null};
  return null;
}
function questHref(id, stop, showChain=false) {
  const parent = current?.view === 'quest' ? current.parent : questParent(href(current?.view || 'home',current?.id).slice(1),stop);
  const params = new URLSearchParams();
  if (parent) params.set('from',parent.hash.slice(1));
  if (parent?.stop != null) params.set('stop',parent.stop);
  if (showChain) params.set('chain','1');
  return href('quest',id) + (params.size ? '?'+params : '');
}
function defaultQuestParent(id) {
  const routes = db.routes.filter(r=>(r.steps || []).some(s=>(s.questIds || []).some(q=>String(q)===id)));
  if(routes.length) {
    const r=routes[0], stop=r.steps.findIndex(s=>(s.questIds || []).some(q=>String(q)===id));
    return questParent(href('route',r.id).slice(1),stop);
  }
  const dungeon = dungeonsByQuest.get(id)?.[0];
  if(dungeon) return questParent(href('dungeon',dungeon.id).slice(1));
  const checklist=base.checklist?.find(row=>row.revealQuestLinks && row.questIds?.includes(id));
  return checklist ? questParent(href('checklist',checklist.id).slice(1)) : questParent('routes');
}
const detailAttributes = ['data-reading-detail','data-chain-id','data-quest-detail'];
function rememberQuestParent(hash, questId) {
  const details = [];
  for (const detail of app.querySelectorAll('details')) {
    const attr = detailAttributes.find(key=>detail.hasAttribute(key));
    if(attr) details.push([attr, detail.getAttribute(attr), detail.open]);
  }
  const auctionQuest=document.activeElement?.getAttribute('data-auction-quest');
  return {hash, questId, auctionQuest, details, filter:{...filter}, page, y:window.scrollY};
}
function restoreQuestParent(parent, bookmark, questId) {
  for(const [attr,value,open] of bookmark?.details || []) {
    if(!detailAttributes.includes(attr)) continue;
    const detail=app.querySelector('details['+attr+'="'+CSS.escape(value)+'"]');
    if(detail) setReadingDetail(detail,open);
  }
  const stop=parent.stop == null ? null : app.querySelector('[data-reading-detail="route-stop-'+parent.stop+'"]');
  if(stop) {
    stop.open=true;
    const link=stop.querySelector('[data-route-quest="'+CSS.escape(bookmark?.questId || questId)+'"]');
    for(let el=link?.parentElement; el && el!==stop; el=el.parentElement) if(el.tagName==='DETAILS') el.open=true;
    (link || stop.querySelector('summary'))?.focus({preventScroll:true});
  }
  if(bookmark?.auctionQuest) {
    app.querySelector('[data-auction-quest="'+CSS.escape(bookmark.auctionQuest)+'"]')?.focus({preventScroll:true});
  }
  if(bookmark) window.scrollTo({top:bookmark.y,behavior:'instant'});
  else if(stop) stop.scrollIntoView({block:'nearest'});
  else window.scrollTo({top:0,behavior:'instant'});
}
function navigate() {
  const [path, query] = location.hash.slice(1).split('?');
  if(path==='progress') history.replaceState(history.state,'',href('checklist'));
  const next=readGuidePath(path==='progress'?'checklist':path), previous=current, hash=href(next.view,next.id);
  const returning=previous?.view==='quest' && previous.parent.hash===hash;
  if(next.view==='quest') {
    const params=new URLSearchParams(query);
    const origin=questParent(params.get('from') || '', params.get('stop'));
    next.parent=origin || defaultQuestParent(next.id);
    next.fromLink=!!origin;
    if(params.get('chain')==='1') next.questChain=questChainForStep(next.id);
    const saved=history.state?.questBookmark;
    if(saved?.hash===next.parent.hash) next.bookmark=saved;
    else if(previous && href(previous.view,previous.id)===next.parent.hash)
      next.bookmark=rememberQuestParent(next.parent.hash,next.id);
    else if(previous?.view==='quest' && previous.parent.hash===next.parent.hash)
      next.bookmark=previous.bookmark;
    if(next.bookmark && next.bookmark!==saved) history.replaceState({...history.state,questBookmark:next.bookmark},'');
  }
  const bookmark=returning ? previous.bookmark : null;
  filter=bookmark?.filter || {};
  if (!bookmark && next.view === "routes") {
    const level = new URLSearchParams(query).get("lev");
    if (level && /^(?:4[0-9]|5[0-9]|60)$/.test(level)) filter.lev = level;
  }
  page=bookmark?.page || 1;
  current=next;
  if(modal.open) modal.close();
  render();
  if(returning) restoreQuestParent(previous.parent,bookmark,previous.id);
  else if(next.questChain) openQuestStep(app.querySelector('[data-search-quest-chain]'),next.id);
  else if(next.view==='checklist' && next.id) app.querySelector('[data-must-id="'+CSS.escape(next.id)+'"]')?.scrollIntoView({block:'center'});
  else window.scrollTo({top:0,behavior:'instant'});
}
const edit=(g,id)=>owner&&editMode?'<button class="edit" data-edit="'+g+'" data-id="'+esc(id)+'">编辑</button>':'';
function add(g,text,parent=''){return owner&&editMode?'<button class="minor" data-add="'+g+'" data-parent="'+esc(parent)+'">'+esc(text)+'</button>':''}
function head(title, subtitle, section = '', parentPage = null) {
  const chapter = section || current?.view;
  const parent = section ? ' <span aria-hidden="true">/</span> <a href="' + href(section) + '">' + esc(titles[section]) + '</a>' : '';
  const detail = parentPage && parentPage.hash!==href(section) ? ' <span aria-hidden="true">/</span> <a href="'+esc(parentPage.hash)+'">'+esc(parentPage.name)+'</a>' : '';
  const crumb = '<div class="crumb"><a href="#home">手册总览</a>' + parent + detail + ' <span aria-hidden="true">/</span> <span aria-current="page">' + esc(title) + '</span></div>';
  const copy = '<h1>' + esc(title) + '</h1>' + (subtitle ? '<p class="lead">' + esc(subtitle) + '</p>' : '');
  if (!['routes', 'dungeons', 'maps', 'gear', 'checklist'].includes(chapter)) return crumb + copy;
  return crumb + '<header class="chapter-heading chapter-' + chapter + '"><div class="chapter-copy">' + copy + '</div><div class="chapter-art" aria-hidden="true"></div></header>';
}
function box(title,content,count=''){return '<section class="box"><div class="section-head"><h2>'+esc(title)+'</h2><small>'+esc(count)+'</small></div>'+content+'</section>'}
function addonDownloadCard() {
  return `<aside class="kit-shelf" aria-labelledby="kit-heading">
    <h2 id="kit-heading">随队插件</h2>
    <section class="kit-entry" aria-labelledby="addon-title">
      <div class="kit-title"><span class="kit-print kit-compass" aria-hidden="true"></span><div>
        <h3 id="addon-title">小队路标</h3><span class="kit-version">0.3.1 试用版</span></div></div>
      <p>进本按 <kbd>M</kbd> 看地图，再按一次或按 <kbd>Esc</kbd> 关闭。出本后按 <kbd>M</kbd> 照常看世界地图。</p>
      <div class="kit-action"><a class="kit-download" href="https://github.com/jasoncaiyb-afk/alliance-expedition-atlas/releases/download/addon-0.3.1/GuildDungeonNav-0.3.1.zip" download="GuildDungeonNav-0.3.1.zip" aria-label="下载小队路标 0.3.1 试用版">下载试用版</a><small>ZIP · 约 66 MB</small></div>
    </section>
    <section class="kit-entry" aria-labelledby="quest-addon-title">
      <div class="kit-title"><span class="kit-print kit-journal" aria-hidden="true"></span><div>
        <h3 id="quest-addon-title">副本任务检查</h3><span class="kit-version">1.1.1</span></div></div>
      <p>输入 <kbd>/fbq</kbd> 选副本，查看当前角色还缺哪些任务链。点开一条链，可查下一环的接取地点、任务目标和副本地图。</p>
      <div class="kit-action"><a class="kit-download" href="https://github.com/jasoncaiyb-afk/alliance-expedition-atlas/releases/download/forever-dungeon-quests-1.1.1/ForeverDungeonQuests-1.1.1.zip" download="ForeverDungeonQuests-1.1.1.zip" aria-label="下载副本任务检查 1.1.1 插件包">下载插件包</a><small>ZIP · 约 14.9 MB</small></div>
    </section>
    <div class="kit-install"><b>安装位置</b><code>_forever_\\Interface\\AddOns\\</code>
      <p>退出游戏，解压后把 <code>GuildDungeonNav</code> 或 <code>ForeverDungeonQuests</code> 文件夹放进去。更新时选择替换。</p></div>
  </aside>`;
}

function stageIndexEntry(stage) {
  const instances = stage.steps.map(itineraryStep).filter(stop => stop && !stop.map);
  const destinations = [...new Set(instances.map(stop => stop.name))].join('、');
  return `<li><a class="stage-entry" href="#routes?lev=${encodeURIComponent(stage.min)}">
    <span class="stage-range"><strong>${esc(range(stage))}</strong><small>级</small></span>
    <span class="stage-copy"><b>${esc(stage.name)}</b><small>五人本 · ${esc(destinations)}</small></span>
    <span class="entry-chevron" aria-hidden="true">›</span></a></li>`;
}

let talentResources, closeTalentPlanner;
async function openTalentPlanner(target) {
  try {
    if (!talentResources) {
      const json = async name => {
        const response = await fetch('./data/'+name+'.json');
        if (!response.ok) throw Error(name);
        return response.json();
      };
      talentResources = base.talents && window.GuideTalentUI
        ? Promise.resolve([base.talents,base['talent-icons'],window.offlineTalentSprite])
        : Promise.all([json('talents'),json('talent-icons'),Promise.resolve('./talent-icons.webp'),
            import('./talent-engine.js?v=823feb090ea9'),import('./talent-ui.js?v=ede08f7ea4be')]);
    }
    const [data,icons,sprite] = await talentResources;
    if (target.isConnected) closeTalentPlanner=window.GuideTalentUI.mount(target,data,icons,sprite);
  } catch (error) {
    talentResources = null;
    if (target.isConnected) {
      target.innerHTML='<p role="alert">天赋资料暂时没有载入。</p><button type="button" class="minor">重新加载</button>';
      target.querySelector('button').onclick=()=>openTalentPlanner(target);
    }
    console.error('Talent planner:',error);
  }
}

function home() {
  const featured = ['kroldok_stronghold', 'uldaman', 'zul_farrak', 'shapers_terrace']
    .map(id => index.dungeons.get(id)).filter(Boolean);
  const dungeons = featured.map(d => `<a class="keep-entry" href="${href('dungeon',d.id)}">
    <span class="keep-range">${esc(range(d))} 级</span><b>${esc(displayName(d))}</b>
    <span class="keep-region">${esc(d.zone)}</span><small>${dungeonQuestCount(d)} 项任务</small></a>`).join('');
  return `<section class="atlas-cover" aria-labelledby="cover-name">
    <div class="wrap cover-copy"><div class="cover-imprint">魔兽世界 · 国服无限</div>
      <h1 id="cover-name"><span>反内卷</span><span>与劳动法普法</span></h1>
      <p>联盟 40–60 级练级路线、五人本任务与全职业装备。</p>
      <div class="cover-actions"><a href="#routes">按等级找路线</a><a href="#maps">翻开副本地图</a></div>
    </div>
  </section>
  <div class="atlas-directory"><div class="wrap directory-inner">
    <a href="#routes"><b>${db.routes.length}</b> 条地图路线</a>
    <a href="#dungeons"><b>${db.dungeons.length}</b> 个副本及分区</a>
    <a href="#dungeons"><b>${db.loot.length.toLocaleString('zh-CN')}</b> 条副本掉落</a>
    <a class="directory-talents" href="#talents">天赋模拟器</a>
    <a class="directory-check" href="#checklist">${icon('flag')} 满级前后必做</a>
  </div></div>
  <div class="wrap atlas-spread"><div class="atlas-register">
    <section class="route-register"><header class="register-title"><h2>练级行程</h2><a href="#routes">全部路线</a></header>
      <ol class="stage-index">${base.itinerary.map(stageIndexEntry).join('')}</ol></section>
    <section class="keep-register"><header class="register-title"><h2>副本速查</h2><a href="#dungeons">全部副本</a></header>
      <div class="keep-index">${dungeons}</div></section>
  </div>${addonDownloadCard()}</div>`;
}

function option(v,label){return '<option value="'+esc(v)+'">'+esc(label??v)+'</option>'}
function select(key,caption,values){const arr=[...new Set(values.filter(v=>v!==''&&v!=null))];return '<select aria-label="'+esc(caption)+'" data-f="'+key+'">'+option('',caption)+arr.map(v=>option(v)).join('')+'</select>'}
function searchBox(placeholder){return '<input type="search" aria-label="'+esc(placeholder)+'" placeholder="'+esc(placeholder)+'" data-f="query" value="'+esc(filter.query||'')+'">'}
function toolbar(content){return '<div class="toolbar">'+content+'</div>'}
function pageRows(rows,fn,size=36){page=Math.min(page,Math.max(1,Math.ceil(rows.length/size)));return rows.slice((page-1)*size,page*size).map(fn).join('')}
function pager(n,size=36){const max=Math.max(1,Math.ceil(n/size));return '<div class="pager"><span class="meta">'+n.toLocaleString()+' 条记录</span>'+(max>1?'<button class="minor" data-pg="-1" '+(page===1?'disabled':'')+'>上一页</button><span>'+page+' / '+max+'</span><button class="minor" data-pg="1" '+(page===max?'disabled':'')+'>下一页</button>':'')+'</div>'}
const none=(t='没有符合条件的记录。')=>'<p class="empty">'+esc(t)+'</p>';
const lvlSelect=()=>select('lev','全部等级',Array.from({length:21},(_,i)=>i+40));
function facts(r,keys){return '<dl class="facts">'+keys.filter(k=>str(r[k])!=='').map(k=>'<dt>'+esc(labels[k]||k)+'</dt><dd>'+val(r[k])+'</dd>').join('')+'</dl>'}
const questAreas = {inside:'副本内', outside:'副本外', mixed:'副本内外', unknown:'地点待核'};
const questFrequencies = {once:'一次性', repeatable:'可重复', unknown:'次数待核'};
function questAreasForPage(q) {
  if(current?.view==='dungeon') return [index.dungeons.get(current.id)];
  if(current?.view!=='quest') return [];
  const from=current.parent?.hash;
  const places=dungeonsByQuest.get(q.id) || [];
  const original=places.find(d=>from===href('dungeon',d.id));
  return original ? [original] : places;
}
function questTraits(q) {
  const rel=q.dungeonRelations, edges=questRelations.get(String(q.id));
  const prev=[...(edges?.prev.values() || [])], next=[...(edges?.next.values() || [])];
  const tags=[];
  if(prev.some(p=>['all','any','active'].includes(p.kind))) tags.push('有前置');
  if(prev.some(p=>p.kind==='chain')) tags.push('有前序衔接');
  if(prev.some(p=>p.kind==='optional')) tags.push('有可选引导');
  if(next.some(p=>p.kind==='optional') || isOptionalStep(chainByQuest.get(q.id),q)) tags.push('可选引导');
  if(next.length) tags.push('有后续');
  if(!rel?.verified) tags.push('关系待核');
  else if(!tags.length) tags.push('独立任务');
  return {tags, frequency:questFrequencies[rel?.repeatability] || questFrequencies.unknown};
}
function questAreaFor(q,d) {
  return d?.questObjectives?.[q.id]?.area || 'unknown';
}
function questAtLevel(q) {
  if(q.min==null || q.min==='') return '可接等级待核';
  return Number(q.min)>0 ? q.min+' 级可接' : '无等级门槛';
}
function questBadge(text, type='') {
  return '<span class="quest-badge '+type+'">'+esc(text)+'</span>';
}
function questFrequencyBadge(frequency) {
  return frequency===questFrequencies.once ? '' : questBadge(frequency);
}
const classOpts=['战士','圣骑士','猎人','潜行者','牧师','萨满祭司','法师','术士','德鲁伊'];
function allowedQuestClasses(q) {
  const value=str(q.classes).trim();
  if (['全职业','全部职业','通用'].includes(value)) return classOpts;
  const aliases={'盗贼':'潜行者','萨满':'萨满祭司'};
  const names=value.split(/[、,，;；/／|\s]+/).map(name=>aliases[name] || name);
  return names.every(name=>classOpts.includes(name)) ? classOpts.filter(name=>names.includes(name)) : [];
}
function questClassLabel(q) {
  const names=allowedQuestClasses(q);
  if (!names.length || names.length===classOpts.length) return '';
  return names.length===1 ? names[0]+'专属' : '仅限'+names.join('、');
}
function chainClassLabel(steps) {
  const labels=[...new Set(steps.map(questClassLabel))];
  if (labels.length===1) return labels[0];
  const limited=labels.filter(Boolean);
  if (limited.length===1) {
    return limited[0].endsWith('专属') ? '含'+limited[0]+'步骤' : '部分步骤'+limited[0];
  }
  return '各步职业限制不同';
}
function classBadge(label) {
  return label ? questBadge(label,'badge-class') : '';
}
function dungeonTaskBadges(q, dungeons) {
  const {tags,frequency}=questTraits(q);
  const area=dungeons.length===1 ? questAreaFor(q,dungeons[0]) : null;
  const otherTags=tags.filter(tag=>!['有前置','有后续','有前序衔接','有可选引导'].includes(tag));
  return '<span class="quest-badges">'+classBadge(questClassLabel(q))+questBadge(questAtLevel(q),'badge-level')+
    (area ? questBadge(questAreas[area],'badge-'+area) : '')+
    questFrequencyBadge(frequency)+(q.pendingCondition?questBadge('接取待核','badge-pending'):'')+otherTags.map(t=>questBadge(t)).join('')+'</span>';
}
function dungeonTaskNotes(q, dungeons) {
  const rel=q.dungeonRelations || {};
  const line=(title,content)=>content ? '<dt>'+esc(title)+'</dt><dd>'+content+'</dd>' : '';
  const places=dungeons.map(d=>{
    const obj=d.questObjectives?.[q.id];
    const prefix=dungeons.length>1?esc(d.name)+' · ':'';
    return prefix+esc(obj?.note || '任务目标地点待核实。');
  }).join('<br>');
  const info=line('目标地点',places)+line('任务链说明',esc(rel.note || ''));
  return '<dl class="facts dungeon-task-facts">'+info+'</dl>';
}
function dungeonTaskMatches(q, d) {
  const traits=questTraits(q);
  return (!filter.area || questAreas[questAreaFor(q,d)]===filter.area) &&
    (!filter.relation || traits.tags.includes(filter.relation)) &&
    (!filter.frequency || traits.frequency===filter.frequency);
}
function qrow(q,chain=null,routeOrigin=null){const c=!!done[q.id];
 const supporting=chain?.contextSteps?.includes(q.id);
 const dungeons=supporting||routeOrigin?(dungeonsByQuest.get(q.id)||[]):questAreasForPage(q), classified=dungeons.length>0;
 const optional=isOptionalStep(chain||chainByQuest.get(q.id),q);
 const choice=chain?.alternatives?.some(ids=>ids.includes(q.id));
 const branch=chain?.stepLabels?.[q.id];
 const branchRequirement=Object.values(chain?.choiceRequires || {}).some(ids=>ids.includes(q.id));
 const ordered=chain && !chain.stepLabels && !chain.alternatives?.length;
 const position=ordered?'第 '+(chain.steps.indexOf(q.id)+1)+' 步':'';
 const stepText=[position,branch,choice?(chain.choiceLabel||'任选其一'):branchRequirement?'本路线必做':optional&&!chain?.assignedSteps?.includes(q.id)?'可选':''].filter(Boolean).join(' · ');
 const routeFields = [['start','接任务'], ['objective','做任务'], ['end','交任务']];
 const journey = routeFields.filter(([key])=>q[key]).map(([key,title])=>'<div><dt>'+title+'</dt><dd>'+val(q[key])+'</dd></div>').join('');
 const pointers=[[q.source,'任务资料'],[q.startSource,'接取依据'],[q.endSource,'交付依据'],[!q.startSource&&!q.endSource?q.locationSource:null,'接交位置']];
 if(classified) {
   const rel=q.dungeonRelations || {};
   pointers.push([rel.minSource,'可接等级依据'],[rel.repeatSource,'领取次数依据'],[rel.source,'任务链依据'],
     ...dungeons.map(d=>[d.questObjectives?.[q.id]?.source,'目标地点依据']),
     ...[...(rel.prev || []),...(rel.next || [])].map(p=>[p.source,'任务关系依据']));
 }
 const refs=[...new Map(pointers.filter(([url])=>url).map(([url,text])=>[url,[url,text]])).values()].map(([url,text])=>source(url,text)).join(' ');
 const more = '<details class="quest-reference"><summary>编号与资料来源</summary><div>任务编号 '+esc(q.id)+' '+refs+'</div></details>';
 const meta = [!classified && q.level?'Lv. '+q.level:'',!classified?q.zone:'',q.extra?'地图补漏':''].filter(Boolean).map(esc).join(' · ');
 const start=current?.view==='dungeon'?'<span class="q-start">'+esc(q.start || '接取点待核')+'</span>':'';
 const linkedDungeons=dungeonsByQuest.get(q.id);
 const routeBadges=classified ? '' : classBadge(questClassLabel(q))+
   (q.pendingCondition?questBadge('接取待核','badge-pending'):'')+
   (linkedDungeons?questBadge('副本任务','badge-inside')+questBadge(questAtLevel(q),'badge-level'):'');
 const contextBadge=supporting?questBadge(dungeons.length===1?'衔接 · '+dungeons[0].name:'衔接任务'):'';
 const badges=contextBadge+(classified ? dungeonTaskBadges(q,dungeons) :
   (routeBadges||supporting) ? '<span class="quest-badges">'+routeBadges+
     (supporting||routeOrigin?questBadge(questAtLevel(q),'badge-level'):'')+'</span>' :
   routeOrigin ? '<span class="quest-badges">'+questBadge(questAtLevel(q),'badge-level')+'</span>' : '');
 const notes=classified?dungeonTaskNotes(q,dungeons):'';
 const menus=classified || current?.view==='quest' ? questRelationMenus(q.id) : '';
 const dungeonLinks=linkedDungeons && current?.view!=='dungeon'?'<dl class="facts"><dt>相关副本</dt><dd>'+linkedDungeons.map(d=>'<a href="'+href('dungeon',d.id)+'">'+esc(d.name)+'</a>').join('、')+'</dd></dl>':'';
 const relations=q.dungeonRelations;
 const duplicatePrereq=relations && (/^未记录(其他)?前置[。.]?$/.test(q.prereq || '') ||
   relations.prev.some(p=>p.name===q.prereq));
 const fields=(classified?['prereq','reward','level']:['prereq','reward','min'])
   .filter(key=>key!=='prereq' || !duplicatePrereq || !classified);
 const recordFacts=facts(q,['pendingCondition',...fields]);
 const fullPage=routeOrigin ? '<a class="route-quest-page" href="'+esc(questHref(q.id,routeOrigin.stop))+
   '" data-route-quest="'+esc(q.id)+'">打开独立任务页</a>' : '';
 return '<div class="checkrow '+(chain?'chain-step ':'')+(c?'done':'')+'"><input type="checkbox" data-q="'+esc(q.id)+'" '+
   (supporting?'data-context-step ':'')+(chain&&(optional||choice)?'data-optional ':'')+'aria-label="完成 '+esc(q.name+(branch?' · '+branch:''))+'" '+(c?'checked':'')+'>'+
   '<div class="quest-copy"><details data-quest-detail="'+esc(q.id)+'"><summary><span>'+esc((stepText?stepText+'　':'')+q.name)+'</span>'+start+badges+'</summary>'+
   '<div class="quest-body"><dl class="quest-journey">'+journey+'</dl>'+dungeonLinks+notes+recordFacts+fullPage+more+edit('quests',q.id)+'</div></details>'+
   menus+(meta?'<div class="quest-meta">'+meta+'</div>':'')+'</div></div>';
}
const questRelations=new Map();
const relationLabels={
  prev:{all:'必做前置',any:'前置任选其一',active:'需在任务日志中',optional:'可选引导',chain:'前序衔接'},
  next:{all:'需要完成前一步',any:'前一步属于任选前置',active:'前一步须在任务日志中',optional:'可选引导的后续',chain:'后续衔接'}
};
function indexQuestRelations() {
  questRelations.clear();
  function add(id, direction, edge, explicit) {
    if(!questRelations.has(id)) questRelations.set(id,{prev:new Map(),next:new Map()});
    const edges=questRelations.get(id)[direction], target=String(edge.id);
    if(explicit || !edges.has(target)) edges.set(target,{...edge,id:target});
  }
  for(const q of db.quests) {
    for(const direction of ['prev','next']) {
      const reverse=direction==='prev'?'next':'prev';
      for(const edge of q.dungeonRelations?.[direction] || []) {
        if(edge.id==null || String(edge.id)===q.id) continue;
        add(q.id,direction,edge,true);
        add(String(edge.id),reverse,{...edge,id:q.id,name:q.name},false);
      }
    }
  }
}
function relatedQuestLevels(rootId, direction) {
  const seen=new Set([rootId]), levels=[];
  let frontier=[rootId];
  while(frontier.length) {
    const level=new Map();
    for(const parentId of frontier) {
      const edges=questRelations.get(parentId)?.[direction];
      for(const edge of edges?.values() || []) {
        if(seen.has(edge.id)) continue;
        if(!level.has(edge.id)) {
          const name=index.quests.get(edge.id)?.name || edge.name || '任务 '+edge.id;
          const label=edge.name?.startsWith(name+'（') ? edge.name : name;
          level.set(edge.id,{id:edge.id,name:label,source:edge.source,via:[]});
        }
        level.get(edge.id).via.push({parentId,kind:edge.kind});
      }
    }
    if(!level.size) break;
    levels.push([...level.values()]);
    frontier=[...level.keys()];
    frontier.forEach(id=>seen.add(id));
  }
  return levels;
}
function questRelationMenus(rootId) {
  const edges=questRelations.get(String(rootId));
  if(!edges) return '';
  const menus=['prev','next'].filter(direction=>edges[direction].size).map(direction=>{
    const title=direction==='prev'?'前置任务':'后续任务';
    return '<details class="quest-relation-menu" data-reading-detail="relations-'+esc(rootId)+'-'+direction+
      '" data-relation-root="'+esc(rootId)+'" data-relation-direction="'+direction+'"><summary>'+title+'</summary><div class="relation-steps"></div></details>';
  });
  return '<div class="quest-relations">'+menus.join('')+'</div>';
}
function relatedQuestMenuBody(rootId,direction) {
  const levels=relatedQuestLevels(rootId,direction), before=direction==='prev';
  const nameCounts=new Map();
  for(const entries of levels) for(const {name} of entries) nameCounts.set(name,(nameCounts.get(name)||0)+1);
  const note=!before && index.quests.get(rootId)?.dungeonRelations?.note;
  return (note?'<p class="footnote">'+esc(note)+'</p>':'')+levels.map((entries,i)=>{
    const title=i===0?(before?'直接前置':'直接后续'):(before?'往前 ':'往后 ')+(i+1)+' 步';
    const items=entries.map(({id,name,source:edgeSource,via})=>{
      const notes=via.map(({parentId,kind})=>{
        const choice=!before && kind==='any' && questRelations.get(id)?.prev.get(parentId)?.kind==='all';
        const relation=choice?'后续任选其一':relationLabels[direction][kind] || '任务衔接';
        return i ? '在《'+(index.quests.get(parentId)?.name || parentId)+'》'+(before?'之前':'之后')+' · '+relation : relation;
      }).join('；');
      const place=str(index.quests.get(id)?.start).split(/[·（(]/)[0].trim();
      const display=(name || '任务 '+id)+(nameCounts.get(name)>1?'（'+(place?place+' · ':'')+id+'）':'');
      return '<li><details class="related-quest" data-reading-detail="relation-'+esc(rootId)+'-'+direction+'-'+esc(id)+
        '" data-related-quest="'+esc(id)+'" data-relation-source="'+esc(edgeSource)+'">'+
        '<summary><strong>'+esc(display)+'</strong><small>'+esc(notes)+'</small></summary><div class="related-quest-info"></div></details></li>';
    }).join('');
    return '<section class="relation-level"><h4>'+title+'</h4><ul>'+items+'</ul></section>';
  }).join('');
}
function relatedQuestInfo(id,sourceUrl) {
  const q=index.quests.get(String(id));
  if(!q) return '<p>任务 '+esc(id)+' 的接取、目标和交付资料待补。</p>'+source(sourceUrl,'查看关系来源');
  const locations=(dungeonsByQuest.get(String(id)) || []).map(d=>d.questObjectives?.[id]?.note).filter(Boolean);
  const fields=[['最低可接等级',questAtLevel(q)],['任务等级',q.level],['职业',questClassLabel(q) || q.classes],['地图',q.zone],
    ['接任务',q.start],['做任务',q.objective],['目标位置',[...new Set(locations)].join(' / ')],['交任务',q.end],
    ['前置条件',q.prereq],['任务奖励',q.reward]];
  return '<dl class="facts">'+fields.filter(([,value])=>value).map(([title,value])=>'<dt>'+title+'</dt><dd>'+val(value)+'</dd>').join('')+
    '</dl>'+source(q.source || sourceUrl,'任务资料');
}
function loadRelationDetail(detail) {
  const direction=detail.dataset.relationDirection, id=detail.dataset.relatedQuest;
  if(!direction && !id) return;
  const body=detail.lastElementChild;
  if(body.childElementCount) return;
  body.innerHTML=direction?relatedQuestMenuBody(detail.dataset.relationRoot,direction):
    relatedQuestInfo(id,detail.dataset.relationSource);
}
function setReadingDetail(detail,open) {
  detail.open=open;
  if(open) loadRelationDetail(detail);
}
function openQuestStep(container,id) {
  const step=container?.querySelector('details[data-quest-detail="'+CSS.escape(id)+'"]');
  if(!step)return;
  for(let el=step;el && el!==app;el=el.parentElement) {
    if(el.tagName==='DETAILS') setReadingDetail(el,true);
  }
  const summary=step.querySelector('summary');
  summary?.focus({preventScroll:true});
  (summary||step).scrollIntoView({block:'center'});
}
app.addEventListener('toggle',e=>{
  if(e.target.tagName==='DETAILS' && e.target.open) loadRelationDetail(e.target);
},true);
const chainByQuest = new Map();
const routeChainByQuest = new Map();
function indexChains() {
  chainByQuest.clear();
  for (const quest of db.quests) {
    if (!quest.questChain) continue;
    const chain=quest.questChain, optional=new Set(chain.optionalSteps || []);
    for(let i=0;i<chain.steps.length-1;i++) {
      const step=index.quests.get(String(chain.steps[i])), following=String(chain.steps[i+1]);
      if(step?.dungeonRelations?.next.some(edge=>edge.kind==='optional' && String(edge.id)===following)) optional.add(step.id);
    }
    const indexed={...chain,optionalSteps:[...optional]};
    for (const id of chain.steps) chainByQuest.set(String(id), indexed);
  }
  routeChainByQuest.clear();
  for (const [id,chain] of chainByQuest) routeChainByQuest.set(id,chain);
  for (const area of [...db.dungeons,...db.routes]) {
    for (const chain of area.questTrunks || []) {
      for (const id of chain.steps) routeChainByQuest.set(String(id),chain);
    }
  }
}

function questGroups(rows) {
  const available = new Map(rows.map(q => [q.id, q]));
  const entries = [];
  const used = new Set();
  for (const q of available.values()) {
    if (used.has(q.id)) continue;
    const chain = chainByQuest.get(q.id);
    const steps = chain ? chain.steps.map(id => available.get(String(id))).filter(Boolean) : [q];
    for (const step of steps) used.add(step.id);
    entries.push({chain: steps.length > 1 ? chain : null, steps});
  }
  return entries;
}
function dungeonQuestGroups(dungeon,rows=dungeon.quests.map(id=>index.quests.get(id)).filter(Boolean),cls='') {
  const local=new Map(rows.map(q=>[q.id,q]));
  const listed=new Set(dungeon.quests);
  const byStep=new Map();
  for(const trunk of dungeon.questTrunks || []) {
    if(!trunk.steps.some(id=>local.has(id))) continue;
    const steps=trunk.steps.map(id=>index.quests.get(id)).filter(q=>q && (listed.has(q.id)
      ? local.has(q.id) : !cls || allowedQuestClasses(q).includes(cls)));
    const localSteps=steps.filter(q=>local.has(q.id));
    const chain={...trunk,id:'dungeon-'+dungeon.id+'-'+trunk.id,
      contextSteps:steps.filter(q=>!local.has(q.id)).map(q=>q.id)};
    const entry={chain,steps,localSteps};
    for(const q of localSteps) byStep.set(q.id,entry);
  }
  for(const entry of questGroups(rows.filter(q=>!byStep.has(q.id)))) {
    for(const q of entry.steps) byStep.set(q.id,entry);
  }
  return [...new Set(rows.map(q=>byStep.get(q.id)))];
}
function routeQuestGroups(rows, cls='') {
  const wanted=new Set(rows.map(q=>q.id));
  const entries=new Map();
  for(const q of rows) {
    const chain=routeChainByQuest.get(q.id);
    const key=chain?chain.id:'quest-'+q.id;
    if(entries.has(key)) continue;
    const steps=chain ? chain.steps.map(id=>index.quests.get(String(id))).filter(step=>
      step && routeChainByQuest.get(step.id)?.id===key && (!cls || allowedQuestClasses(step).includes(cls))) : [q];
    const localSteps=steps.filter(step=>wanted.has(step.id));
    entries.set(key,{key,steps,localSteps,chain:steps.length>1?{...chain,
      contextSteps:steps.filter(step=>!wanted.has(step.id)).map(step=>step.id)}:null});
  }
  return [...entries.values()];
}
function questChainForStep(id) {
  const chain=routeChainByQuest.get(id);
  if(!chain)return null;
  const rows=chain.steps.map(String).filter(step=>routeChainByQuest.get(step)?.id===chain.id)
    .map(step=>index.quests.get(step)).filter(Boolean);
  const entry=routeQuestGroups(rows)[0];
  return entry?.chain ? entry : null;
}
function isOptionalStep(chain, q) {
  return chain?.optionalSteps?.includes(q.id) === true;
}
function questProgress({chain,steps,localSteps=steps}) {
  const ids=new Set(localSteps.map(q=>q.id));
  const choices=(chain?.alternatives||[]).map(options=>options.filter(id=>ids.has(id))).filter(group=>group.length);
  const assigned=localSteps.filter(q=>chain?.assignedSteps?.includes(q.id));
  const choiceIds=new Set(choices.flat());
  const optional=localSteps.filter(q=>!choiceIds.has(q.id) && isOptionalStep(chain,q));
  const required=localSteps.filter(q=>!choiceIds.has(q.id) && !isOptionalStep(chain,q));
  // An old group composed entirely of optional tasks can still be tracked.
  const targets=required.length || choices.length ? required : optional;
  const choiceDone=id=>done[id] && (chain?.choiceRequires?.[id]||[]).every(need=>!ids.has(need)||done[need]);
  const marked=targets.filter(q=>done[q.id]).length+choices.filter(group=>group.some(choiceDone)).length;
  const total=targets.length+choices.length;
  return {required,optional,choices,assigned,marked,total,complete:total>0 && marked===total};
}
function completion(steps) {
  return steps.filter(q => done[q.id]).length + '/' + steps.length;
}
function questGroupMatches(entry) {
  const {chain,steps}=entry;
  if (filter.pending && questProgress(entry).complete) return false;
  if (!filter.query || contains(chain?.name, filter.query)) return true;
  return steps.some(q => questStepSearch(q,chain));
}
function questStepSearch(q,chain) {
  return !filter.query || contains([q.name,q.zone,q.start,q.end,q.reward,chain?.stepLabels?.[q.id]],filter.query);
}
function dungeonStepMatches(q, dungeon, chain) {
  const textMatch=contains(chain?.name,filter.query||'') || questStepSearch(q,chain);
  return textMatch && dungeonTaskMatches(q,dungeon);
}
function questStepContext(q) {
  const chain = chainByQuest.get(q.id);
  if (!chain) return '';
  const position = chain.steps.indexOf(q.id);
  const neighbor = (offset, text) => {
    const step = index.quests.get(chain.steps[position + offset]);
    return step ? '<a href="' + esc(questHref(step.id)) + '">' + text + '：' + esc(step.name) + '</a>' : '';
  };
  return '<p class="footnote">' + [esc(chain.name) + ' · 第 ' + (position + 1) + '/' + chain.steps.length + ' 步' + (isOptionalStep(chain,q) ? '（可选）' : ''), neighbor(-1,'上一步'), neighbor(1,'下一步')].filter(Boolean).join('　') + '</p>';
}
function questChainRow(entry,routeOrigin=null) {
  const {chain,steps,localSteps=steps}=entry;
  if (!chain) return qrow(steps[0],null,routeOrigin);
  const {required,optional,choices,assigned,marked,total,complete}=questProgress(entry);
  const counter = assigned.length
    ? [required.length?'必做 '+completion(required):'', '分派步骤已勾 '+completion(assigned)].filter(Boolean).join(' · ')
    : choices.length ? (routeOrigin?'本清单进度 ':current?.questChain?'任务链进度 ':'本副本进度 ')+marked+'/'+total+' · '+(chain.choiceLabel||'分支任选其一') : optional.length
    ? [required.length ? '必做 ' + completion(required) : '', '可选 ' + completion(optional)].filter(Boolean).join(' · ')
    : (chain.contextSteps?.length?(routeOrigin?'本清单已完成 ':'本副本已完成 '):'已完成 ') + completion(localSteps) + ' 步';
  const checkLabel = (routeOrigin && chain.contextSteps?.length ? '勾选本清单步骤：' :
    optional.length && required.length ? '勾选本组必做步骤：' : '勾选本组全部步骤：') + chain.name;
  const flag = complete ? ' checked' : marked ? ' data-mixed' : '';
  const dungeon=current?.view==='dungeon' ? index.dungeons.get(current.id) : null;
  const classifiedFilter=!!(dungeon && (filter.area || filter.relation || filter.frequency));
  let badges=classBadge(chainClassLabel(steps));
  if(steps.some(q=>q.pendingCondition)) badges+=questBadge('含接取待核','badge-pending');
  if(!dungeon && steps.some(q=>dungeonsByQuest.has(q.id))) badges+=questBadge('含副本任务','badge-inside');
  if(dungeon) {
    const levels=localSteps.map(q=>q.min).filter(v=>v!=null && v!=='').map(Number);
    const low=Math.min(...levels), high=Math.max(...levels);
    const level=levels.length!==localSteps.length ? '见各步可接等级' : low===high ? questAtLevel(localSteps[0]) : '各步最低 '+low+'–'+high+' 级';
    const areas=[...new Set(localSteps.map(q=>questAreaFor(q,dungeon)))];
    const place=areas.length===1 ? questAreas[areas[0]] : areas.includes('unknown') ? '各步地点见详情' : '副本内外分步';
    const freq=[...new Set(steps.map(q=>questTraits(q).frequency))];
    badges+=questBadge(level,'badge-level')+questBadge(place,areas.length===1?'badge-'+areas[0]:'badge-mixed')+
      (freq.length===1?questFrequencyBadge(freq[0]):'')+questBadge('任务链');
  }
  if(badges) badges='<span class="quest-badges">'+badges+'</span>';
  const control=choices.length || assigned.length
    ? '<span class="quest-choice-mark" aria-hidden="true">'+(complete?'✓':'◇')+'</span>'
    : '<input type="checkbox" data-chain-check="' + esc(chain.id) + '" aria-label="' + esc(checkLabel) + '"' + flag + '>';
  return '<div class="quest-chain-row">'+control+
    '<details class="quest-chain" data-chain-id="' + esc(chain.id) + '"' + (!dungeon && !routeOrigin && filter.query ? ' open' : '') + '><summary><strong>' + esc(chain.name) + '</strong> <span class="chain-count">' + esc(counter) + '</span>'+badges+'</summary>' +
    '<div class="chain-steps">' + steps.map(q => classifiedFilter && localSteps.includes(q) && dungeonStepMatches(q,dungeon,chain) ? '<div class="quest-filter-hit"><span>符合筛选</span>'+qrow(q,chain)+'</div>' : qrow(q,chain,routeOrigin)).join('') + '</div>' + source(chain.source,'任务链来源') + '</details></div>';
}
function questList(rows, emptyText, size = 10) {
  const scoped = rows.filter(q => (!filter.zone || q.zone === filter.zone) && (!filter.cls || allowedQuestClasses(q).includes(filter.cls)));
  const dungeon=current?.view==='dungeon'?index.dungeons.get(current.id):null;
  const routeOrigin=current?.view==='route'?{}:null;
  const groups=dungeon?dungeonQuestGroups(dungeon,scoped,filter.cls):
    routeOrigin?routeQuestGroups(scoped,filter.cls):questGroups(scoped);
  const hasDungeonFilter=filter.area || filter.relation || filter.frequency;
  const entries=groups.filter(questGroupMatches).filter(entry=>!dungeon || !hasDungeonFilter ||
    (entry.localSteps||entry.steps).some(q=>dungeonStepMatches(q,dungeon,entry.chain)));
  return (pageRows(entries, entry=>questChainRow(entry,routeOrigin), size) || none(emptyText)) + pager(entries.length, size);
}
function routeQuestStops(buckets) {
  const entries=routeQuestGroups(buckets.flat());
  const byQuest=new Map(entries.flatMap(entry=>entry.localSteps.map(q=>[q.id,entry])));
  const shown=new Set();
  return buckets.map(rows=>{
    const atStop=new Map();
    for(const q of rows) {
      const entry=byQuest.get(q.id);
      if(!atStop.has(entry)) atStop.set(entry,[]);
      atStop.get(entry).push(q);
    }
    const items=[];
    for(const [entry,quests] of atStop) {
      items.push({entry,quests,repeat:shown.has(entry)});
      shown.add(entry);
    }
    return items;
  });
}
function routeQuestRows(items, key, stop=null) {
  if(!items.length) return '';
  return '<div class="route-quest-list">'+items.map(({entry,quests,repeat})=>{
    const target=key+'-'+entry.key;
    if(!repeat) {
      const chain=entry.chain && {...entry.chain,id:target};
      return '<div class="route-quest-entry box" data-route-target="'+esc(target)+'">'+
        questChainRow({...entry,chain},{stop})+'</div>';
    }
    const label=[...new Set(quests.map(q=>q.name))].join('、');
    return '<p class="route-quest-follow"><button type="button" data-route-jump="'+esc(target)+
      '" data-focus-step="'+esc(quests[0].id)+'">本段接着做 '+esc(label)+'</button></p>';
  }).join('')+'</div>';
}
function dungeonQuestCount(dungeon) {
  return dungeonQuestGroups(dungeon).length;
}
function pending(){return '<label class="inline-check"><input type="checkbox" data-f="pending" '+(filter.pending?'checked':'')+'>只看未完成</label>'}
function tabs(values,active){return '<div class="tabs" role="group" aria-label="查看内容">'+values.map(([k,n])=>'<button type="button" aria-pressed="'+(active===k)+'" class="tab '+(active===k?'on':'')+'" data-tab="'+k+'">'+esc(n)+'</button>').join('')+'</div>'}
function nearbyQuests(s,quests){
 const anchors=(s.questIds||[]).map(id=>index.quests.get(String(id))).filter(Boolean);
 const stops=anchors.flatMap(q=>[q.start,q.end]).filter(v=>v&&!/待核|未收录|不详/.test(v));
 const npc=(place,zone)=>str(place).replace(/[（(][0-9.]+[,，] *[0-9.]+[）)]/g,'').replace(zone,'').replace(/^[ ·，,]+|[ ·，,]+$/g,'').trim();
 const coords=place=>{const m=str(place).match(/[（(]([0-9.]+)[,，] *([0-9.]+)[）)]/);return m?[Number(m[1]),Number(m[2])]:null};
 return quests.filter(q=>q.extra&&!q.pendingCondition&&!anchors.some(a=>a.id===q.id)&&q.start&&stops.some(stop=>{
  const a=coords(stop),b=coords(q.start);if(a&&b)return !!q.zone&&str(stop).includes(q.zone)&&str(q.start).includes(q.zone)&&Math.hypot(a[0]-b[0],a[1]-b[1])<=2;
  const name=npc(stop,q.zone);return name.length>=2&&name===npc(q.start,q.zone);
 }));
}
function itineraryStep(step) {
  const map = step.kind === 'route';
  const record = index[map ? 'routes' : 'dungeons'].get(String(step.id));
  if (!record) return null;
  return {step, map, name:map ? record.zone || record.name : record.name,
    url:href(map ? 'route' : 'dungeon',record.id)};
}

function itineraryQuests(ids) {
  return (ids || []).map(id=>index.quests.get(String(id))).filter(Boolean).map(q=>
    '<a class="stage-quest" href="'+esc(questHref(q.id))+'">'+esc(q.name)+
    ' <small>'+esc(questAtLevel(q))+'</small>'+classBadge(questClassLabel(q))+'</a>'
  ).join('');
}

function auctionPrepRow(entry, groupName) {
  const id=String(entry.questId), quest=index.quests.get(id);
  const name=quest?.name || '任务 '+id;
  const title=quest ? '<a href="'+esc(questHref(id))+'" data-auction-quest="'+esc(id)+'">'+esc(name)+'</a>' :
    source(entry.source,name) || esc(name);
  const places=[...new Set([entry.group,quest?.zone])].filter(name=>name && name!==groupName);
  const metadata=[...places,quest && questAtLevel(quest)].filter(Boolean);
  const items=entry.items.map(item=>{
    const url=safeUrl(item.source);
    const label=url ? '<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer" title="查看物品资料">'+
      esc(item.name)+'</a>' : esc(item.name);
    return '<li>'+label+' <b>×'+esc(item.qty)+'</b></li>';
  }).join('');
  return '<li class="auction-row"><div class="auction-task">'+title+
    (quest?classBadge(questClassLabel(quest)):'')+(done[id]?'<span class="auction-done">已完成</span>':'')+
    '</div><div class="auction-meta">'+metadata.map(esc).join(' · ')+'</div>'+
    '<ul class="auction-items" aria-label="每人所需物品">'+items+'</ul>'+
    (quest?.end?'<p class="auction-handin"><strong>交给</strong> '+esc(quest.end)+'</p>':'')+
    (entry.note?'<p class="auction-note">'+esc(entry.note)+'</p>':'')+'</li>';
}

function auctionPrep(stage, entries, expanded) {
  if(!entries.length) return '';
  const modes=[['turnin','买齐可交'],['partial','买了还要做']];
  function tally(rows) {
    return modes.map(([mode,title])=>{
      const count=rows.filter(row=>row.mode===mode).length;
      return count ? title+' '+count : '';
    }).filter(Boolean).join(' · ');
  }
  function sections(rows, groupName='') {
    return modes.map(([mode,title])=>{
      const matching=rows.filter(row=>row.mode===mode);
      return matching.length ? '<section class="auction-group"><h4>'+title+'</h4>'+
        '<ul class="auction-list">'+matching.map(entry=>auctionPrepRow(entry,groupName)).join('')+'</ul></section>' : '';
    }).join('');
  }
  const areas=new Map();
  for(const entry of entries) {
    const name=entry.group || index.quests.get(String(entry.questId))?.zone || '其他任务';
    if(!areas.has(name)) areas.set(name,[]);
    areas.get(name).push(entry);
  }
  let lists;
  if(entries.length>5 && areas.size>1) {
    const stops=stage.steps.map(itineraryStep).filter(Boolean);
    const rank=name=>{
      const n=stops.findIndex(stop=>name.includes(stop.name) || stop.name.includes(name) || stop.step.leg?.includes(name));
      return n<0?stops.length:n;
    };
    lists=[...areas].sort(([a],[b])=>rank(a)-rank(b)).map(([name,rows])=>
      '<details class="auction-area" data-reading-detail="auction-area-'+esc(stage.id)+'-'+esc(name)+'"'+(expanded?' open':'')+'>'+
      '<summary><strong>'+esc(name)+'</strong><span>'+esc(tally(rows))+'</span></summary>'+sections(rows,name)+'</details>'
    ).join('');
  } else {
    lists=sections(entries);
  }
  return '<details class="auction-prep" data-reading-detail="auction-'+esc(stage.id)+'"'+(expanded?' open':'')+'>'+
    '<summary><strong>出发前逛拍卖行</strong><span>'+esc(tally(entries))+'</span></summary>'+
    '<p class="auction-intro">数量按每人交一次计算。先看前置和职业、专业要求，再按这趟要做的任务买。价格和库存以游戏内拍卖行为准。</p>'+lists+'</details>';
}

function itineraryStage(stage, selectedRoute, purchases=[], expandPurchases=false) {
  const stops = stage.steps.map(itineraryStep).filter(Boolean);
  const legs = [];
  for (const stop of stops) {
    const label = stop.step.leg || '';
    if (!legs.length || legs[legs.length-1].label !== label) legs.push({label, stops:[]});
    legs[legs.length-1].stops.push(stop);
  }
  const questsByStop=selectedRoute?[]:routeQuestStops(stops.map(({step})=>
    (step.questIds||[]).map(id=>index.quests.get(String(id))).filter(Boolean)));
  let noteIndex=0;
  function routeStop({step,map,name,url}, position) {
    const here = map && step.id===selectedRoute;
    const content = '<small>'+(map?'地图':'进本')+'</small><b>'+esc(name)+'</b>';
    const start = position && step.alternative===true ? '<li class="it-choice"><span class="it-or">或</span>' : '<li>';
    return start+(here ? '<span aria-current="step" class="it-stop here">'+content+'</span>' :
      '<a class="it-stop '+(map?'map-stop':'instance-stop')+'" href="'+esc(url)+'">'+content+'</a>')+'</li>';
  }
  function note({step,name,url}, position) {
    const details = [['接取',step.pickup],['本内',step.inside],['交付',step.handIn]].filter(([,v])=>v);
    const quests = routeQuestRows(questsByStop[noteIndex++] || [],'stage-'+stage.id);
    const choice = position && step.alternative===true ? '<span class="it-or">或</span>' : '';
    return '<li>'+choice+'<a class="it-stop-title" href="'+esc(url)+'">'+esc(name)+'</a>'+
      (step.note?'<p>'+esc(step.note)+'</p>':'')+
      (details.length?'<dl class="it-locations">'+details.map(([label,value])=>'<dt>'+label+'</dt><dd>'+esc(value)+'</dd>').join('')+'</dl>':'')+
      quests+(step.source?source(step.source,'核对资料'):'')+'</li>';
  }
  const route = legs.map(({label,stops})=>'<div class="it-leg">'+
    (label?'<strong class="it-leg-label">'+esc(label)+'</strong>':'')+
    '<ol class="it-sequence" aria-label="'+esc(label||'地图与进本顺序')+'">'+stops.map(routeStop).join('')+'</ol></div>').join('');
  const notes = legs.map(({label,stops})=>(label?'<h4 class="it-leg-heading">'+esc(label)+'</h4>':'')+
    '<ol>'+stops.map(note).join('')+'</ol>').join('');
  return '<article class="it-stage"><h3><span class="it-level">'+esc(range(stage))+' 级</span>'+esc(stage.name)+'</h3>'+
    (stage.summary?'<p class="it-summary">'+esc(stage.summary)+'</p>':'')+
    auctionPrep(stage,purchases,expandPurchases)+route+
    '<details class="it-guidance" data-reading-detail="it-'+esc(stage.id)+'"><summary>沿途怎么走、进本前接什么</summary>'+notes+'</details></article>';
}

function routeListing() {
  const query = (filter.query || '').trim(), level = Number(filter.lev || 0);
  const seenPurchases=new Set();
  const stages=base.itinerary.map(stage=>{
    const entries=(stage.auctionPrep || []).filter(row=>{
      const id=String(row.questId);
      if(seenPurchases.has(id)) return false;
      seenPurchases.add(id);
      return true;
    });
    if(level && (level<stage.min || level>stage.max)) return '';
    const purchases=query ? entries.filter(row=>{
      const quest=index.quests.get(String(row.questId));
      return contains([quest?.name,quest?.zone,quest?.classes,row.group,row.note,...row.items.map(item=>item.name)],query);
    }) : entries;
    const routeMatch=!query || contains([stage.name,...stage.steps.map(step=>itineraryStep(step)?.name)],query);
    return routeMatch || purchases.length ? itineraryStage(stage,null,purchases,!!query) : '';
  }).join('');
  const matches = db.routes.filter(r=>(!query || contains([displayName(r),r.zone,r.summary],query)) &&
    (!level || level>=Number(r.min || 0) && level<=Number(r.max || 60)));
  const cards = matches.map(r=>'<a class="route-map-link" href="'+href('route',r.id)+'"><span class="route-map-copy"><strong>'+
    esc(r.zone || r.name)+'</strong><span>'+esc(r.name)+'</span></span><span class="route-level">'+
    esc(range(r))+' 级</span></a>').join('');
  return head('练级路线','沿箭头做地图任务、穿插五人本。点地图查接交顺序，点副本查任务和掉落。')+
    toolbar(searchBox('查地图、副本、采购物品或任务')+lvlSelect()+add('routes','新增路线'))+
    '<section class="itinerary-plan" aria-label="分阶段主路线">'+
    (stages || none('没有符合条件的主路线阶段。'))+'</section>'+
    '<details class="it-directory" data-reading-detail="all-route-maps"'+(query||level?' open':'')+
    '><summary>按地图查全部路线 <small>'+matches.length+' 张地图</small></summary>'+
    (cards?'<div class="route-map-grid">'+cards+'</div>':none())+'</details>';
}

function route(r) {
  if (!r) return missing();
  const steps = r.steps || [];
  const stepIds = new Set(steps.flatMap(s => s.questIds || []).map(String));
  const nearZones = new Set(str(r.zone).split(/[、，,／/·]/).map(s => s.trim()));
  const linkedIds = new Set((r.relatedQuestIds || []).map(String));
  const inArea = allQuests.filter(q => nearZones.has(q.zone) || linkedIds.has(q.id) ||
    q.relatedZones?.some(zone=>nearZones.has(zone)) || stepIds.has(String(q.id)));
  const main = [...stepIds].map(id => index.quests.get(id)).filter(Boolean);
  const extras = inArea.filter(q => q.extra || !stepIds.has(String(q.id)));
  const scope = filter.tab || 'itinerary';
  const metadata = '<div class="route-overview"><span>' + icon('map') + esc(r.zone || '联盟') +
    '</span><span class="route-level">' + esc(range(r)) + ' 级</span><span>' + steps.length +
    ' 个路段</span>' + source(r.source) + edit('routes',r.id) + '</div>';
  const stages = base.itinerary.filter(stage=>stage.steps.some(step=>step.kind==='route' && String(step.id)===r.id));
  const context = stages.length ? '<section class="route-in-plan"><h2>这张地图在主线的位置</h2>'+stages.map(s=>itineraryStage(s,r.id)).join('')+'</section>' : '';
  const sections = tabs([['itinerary','行进顺序'],['main','主路线任务'],['extra','地图补漏清单']],scope);
  if (scope !== 'itinerary') {
    const rows = scope === 'main' ? main : extras;
    return head(r.name,'','routes') + metadata + context + sections +
      box(scope === 'main' ? '沿途任务' : '回头补做',
        toolbar(searchBox('查任务或接取地点') + select('cls','全部职业',classOpts) + pending()) + questList(rows));
  }
  const stops = steps.map(s => {
    const quests = [...new Set((s.questIds || []).map(String))].map(id => index.quests.get(id)).filter(Boolean);
    return {step:s, quests, completed:quests.filter(q => done[q.id]).length};
  });
  const plan=routeQuestStops(stops.map(s=>s.quests));
  const onRoute=new Set(plan.flat().map(({entry})=>entry.key));
  const nearby=routeQuestStops(steps.map(step=>nearbyQuests(step,inArea).filter(q=>
    !onRoute.has(routeChainByQuest.get(q.id)?.id || 'quest-'+q.id))));
  const next = stops.findIndex(s => !s.quests.length || s.completed < s.quests.length);
  const timeline = stops.map(({step,quests,completed},i) => {
    const finished = quests.length > 0 && completed === quests.length;
    const status = quests.length ? '已做 ' + completed + ' / ' + quests.length + ' 步' : '';
    return '<li class="route-stop' + (finished ? ' is-complete' : '') + '"><details data-reading-detail="route-stop-' + i + '"' +
      (i === next ? ' open' : '') + '><summary><span class="route-stop-number" aria-label="路段 ' + (i + 1) +
      '">' + (i + 1) + '</span><strong>' + esc(step.title) + '</strong><span class="route-stop-count">' +
      (finished ? icon('check') : '') + status + '</span><span class="route-chevron" aria-hidden="true"></span></summary>' +
      '<div class="route-stop-body">' + (step.body ? '<p>' + esc(step.body) + '</p>' : '') +
      routeQuestRows(plan[i],'route-'+r.id,i) +
      (nearby[i].length?'<details class="nearby" data-reading-detail="nearby-'+i+
        '"><summary>经过接交点时可留意</summary>'+routeQuestRows(nearby[i],'nearby-'+r.id,i)+'</details>':'') +
      '</div></details></li>';
  }).join('');
  return head(r.name,'','routes') + metadata + context + sections +
    '<section class="route-itinerary" aria-label="行进顺序">' + (r.summary ? '<p class="route-brief">' + esc(r.summary) + '</p>' : '') +
    (timeline ? '<ol class="route-stops">' + timeline + '</ol>' : none('这条路线还没有添加路段。')) + '</section>';
}
function quality(q){const lookup={'普通':1,'优秀':2,'精良':3,'稀有':3,'史诗':4,'传说':5,'绿色':2,'蓝色':3,'紫色':4};return 'q'+(lookup[q]??Number(q))}
function dungeonListing() {
  const rows = db.dungeons.filter(d =>
    (!filter.query || contains([displayName(d), d.zone, d.summary], filter.query)) &&
    (!filter.lev || (Number(filter.lev) >= Number(d.min || 0) && Number(filter.lev) <= Number(d.max || 60)))
  );
  const cards = rows.map(d => {
    const entries = dungeonQuestGroups(d);
    const cleared = entries.filter(entry=>questProgress(entry).complete).length;
    const progress = cleared ? '已完成 ' + cleared + ' / ' + entries.length + ' 项' : entries.length + ' 项任务';
    return '<a class="instance-card" href="' + href('dungeon',d.id) + '">' +
      '<span class="instance-level"><small>等级</small><b>' + esc(range(d)) + '</b></span>' +
      '<span class="instance-label"><strong>' + esc(displayName(d)) + '</strong><span>' +
      [d.zone,progress].filter(Boolean).map(esc).join(' · ') + '</span></span></a>';
  });
  return head('五人副本','按等级找副本，进本前对任务，打完查掉落。') +
    toolbar(searchBox('查副本或所在地图') + lvlSelect() + add('dungeons','新增副本')) +
    (cards.length ? '<div class="instance-grid">' + cards.join('') + '</div>' : none());
}

function dungeonLoot(rows) {
  if (!rows.length) return none('没有找到符合条件的掉落。');
  const bySource = new Map();
  for (const r of rows) {
    const boss = r.boss || '来源待补';
    if (!bySource.has(boss)) bySource.set(boss, []);
    bySource.get(boss).push(r);
  }
  const groups = [...bySource];
  const perPage = 8;
  const open = groups.length === 1 || (filter.query && rows.length <= 16);
  const groupHtml = ([boss, drops]) =>
    '<details class="instance-loot-group" data-reading-detail="loot-' + esc(boss) + '"' + (open ? ' open' : '') + '><summary><b>' +
    esc(boss) + '</b><span>' + drops.length + ' 件</span></summary>' +
    '<div class="table-scroll"><table class="data"><thead><tr><th scope="col">物品</th><th scope="col">部位 / 分类</th><th scope="col">属性与用途</th></tr></thead><tbody>' +
    drops.map(r => '<tr><td><a class="instance-item ' + esc(quality(r.quality)) + '" href="' +
      href('item','loot:' + r.id) + '">' + esc(r.name) + '</a></td><td>' + val(r.slot || r.category) +
      '</td><td>' + val(r.use || str(r.roles) || r.classes) + '</td></tr>').join('') +
    '</tbody></table></div></details>';
  return '<div class="instance-results"><h2>按掉落来源查看</h2><span>' + groups.length +
    ' 个来源 · ' + rows.length + ' 条掉落</span></div>' + pageRows(groups,groupHtml,perPage) +
    (groups.length > perPage ? pager(groups.length,perPage) : '');
}

function dungeonBrief(summary) {
  if (!summary) return '';
  const text = str(summary).trim();
  const first = text.match(/^.*?[。！？]/u)?.[0] || text;
  const rest = text.slice(first.length).trim();
  const extra = rest ? '<details data-reading-detail="instance-note"><summary>更多提醒</summary><p>' + esc(rest) + '</p></details>' : '';
  return '<aside class="instance-brief">' + icon('flag') + '<div><b>进本提醒</b><p>' +
    esc(first) + '</p>' + extra + '</div></aside>';
}
function fits(list,choice){if(!choice)return true;const v=str(list);if(!v)return false;const alias={'潜行者':['潜行者','盗贼'],'萨满祭司':['萨满'],'物理输出':['物理','近战','远程物理'],'法术输出':['法系','施法','法术'],'输出':['输出','近战','物理','远程','法系','法术'],'坦克':['坦克','防御'],'治疗':['治疗']};return /全职业|全部职业|全职责|通用/.test(v)||(alias[choice]||[choice]).some(a=>v.includes(a))}
function dungeon(d) {
  if (!d) return missing();
  const tab = filter.tab || 'quest';
  const qs = (d.quests || []).map(id => index.quests.get(String(id))).filter(Boolean);
  const loot = db.loot.filter(r => r.dungeonId === d.id || r.dungeon === d.name);
  const equipment = loot.filter(r => r.category === '装备');
  const other = loot.filter(r => r.category !== '装备');
  const sections = [
    ['quest','flag','副本任务',dungeonQuestCount(d)],
    ['equip','bag','装备掉落',equipment.length],
    ['other','keep','其他掉落',other.length]
  ];
  const switches = sections.map(([key,mark,label,count]) =>
    '<button type="button" class="instance-tab" data-tab="' + key + '" aria-pressed="' +
    (tab === key) + '">' + icon(mark) + '<span>' + label + '</span><b>' + count + '</b></button>'
  ).join('');
  let body;
  if (tab === 'quest') {
    const relations=[...new Set(qs.flatMap(q=>questTraits(q).tags))];
    const help=(filter.area || filter.frequency || filter.relation) ? '任务链保留前后步骤，符合筛选的步骤会单独标出。' : '地点按这一步的任务目标判断。等级为最低可接等级，有前置时还要满足前置条件。';
    body = toolbar(searchBox('查任务或奖励') + select('area','全部目标地点',Object.values(questAreas).filter(a=>qs.some(q=>questAreas[questAreaFor(q,d)]===a))) +
      select('relation','全部任务关系',relations) + select('frequency','全部领取次数',qs.map(q=>questTraits(q).frequency)) +
      select('cls','全部职业',classOpts) + pending() +
      add('quests','补一条副本任务',d.id)) + '<p class="quest-class-help">'+help+'</p><div class="box instance-quests">' +
      questList(qs,'目前没有已核实的匹配任务。',8) + '</div>';
  } else {
    const isEquip = tab === 'equip';
    const rows = isEquip ? equipment : other;
    const category = r => isEquip ? r.slot : r.category;
    const filtered = rows.filter(r =>
      (!filter.query || contains([r.name,r.boss,r.use], filter.query)) &&
      (!filter.boss || r.boss === filter.boss) && (!filter.sub || category(r) === filter.sub) &&
      fits(r.classes,filter.cls)
    );
    body = toolbar(searchBox('查物品、首领或用途') + select('boss','全部掉落来源',rows.map(r => r.boss)) +
      select('sub',isEquip ? '全部部位' : '全部类别',rows.map(category)) +
      (isEquip ? select('cls','全部职业',classOpts) : '') + add('loot','补一条掉落',d.id)) +
      '<div class="box instance-loot">' + dungeonLoot(filtered) + '</div>';
  }
  return head(displayName(d),'','dungeons') + '<div class="instance-meta"><b>等级 ' + esc(range(d)) +
    '</b><span>' + esc(d.zone) + '</span>' + source(d.source) + edit('dungeons',d.id) + '</div>' +
    (base.maps?.length ? dungeonMapSection(d) : '') + dungeonBrief(d.summary) + '<div role="group" aria-label="副本资料" class="instance-tabs">' +
    switches + '</div>' + body;
}
function gearDirection(r) {
  return r.priority || (rank(r) ? '专门获取' : '顺路获取');
}
function gearRow(r) {
  const title = esc(r.name);
  const qualityClass = quality(r.quality);
  const slot = [r.quality, r.slot].filter(Boolean).map(val).join(' · ');
  const stats = str(r.benefit).split(/[，。；]/).filter(Boolean);
  const places = str(r.location).split(/\s+·\s+/);
  const place = places[0] || r.sourceType;
  const target = places.length>1 && r.sourceType!=='拍卖行' && places.at(-1)!==r.name ? places.at(-1) : '';
  const origin = [r.sourceType!==place ? r.sourceType : '',target].filter(Boolean).join(' · ');
  return '<tr><td><a class="gear-result-name '+qualityClass+'" href="'+href('item','gear:'+r.id)+'">'+title+'</a><small>'+slot+'</small></td>'+
    '<td><strong>'+val(place)+'</strong>'+(origin?'<small>'+esc(origin)+'</small>':'')+'</td>'+
    '<td class="gear-stats-preview">'+(stats.length ? esc(stats.slice(0,2).join('，'))+(stats.length>2?'…':'') : '—')+'</td></tr>';
}
function gearPage() {
  const list = db.gear;
  const scoped = list.filter(r=>(!filter.query || contains([r.name,r.location,r.slot,r.benefit],filter.query)) &&
    fits(r.classes,filter.cls) && fits(r.roles,filter.role) && (!filter.path || r.sourceType===filter.path) &&
    (!filter.lev || !r.level || Number(r.level)<=Number(filter.lev)));
  const rows = scoped.filter(r=>!filter.tier || gearDirection(r)===filter.tier)
    .sort((a,b)=>rank(a)-rank(b) || Number(b.level||0)-Number(a.level||0) || a.name.localeCompare(b.name,'zh'));
  const directions = [
    ['', '全部装备', '所有获取途径', 'bag', scoped.length],
    ['顺路获取', '顺路获取', '任务奖励、五人本掉落', 'map', scoped.filter(r=>gearDirection(r)==='顺路获取').length],
    ['专门获取', '专门获取', '制造、声望、拍卖行等', 'flag', scoped.filter(r=>gearDirection(r)==='专门获取').length]
  ];
  const choices = directions.map(([value,label,description,mark,count])=>
    '<button type="button" class="gear-direction" data-pick-filter="tier" data-value="'+value+'" aria-pressed="'+((filter.tier||'')===value)+'">'+
    '<span class="gear-mark">'+icon(mark)+'</span><span class="gear-direction-copy"><strong>'+label+'</strong><small>'+description+'</small></span>'+
    '<span class="gear-direction-count">'+count.toLocaleString()+' 条</span></button>').join('');
  const controls = toolbar(searchBox('查装备、部位或地点')+lvlSelect()+select('cls','全部职业',classOpts)+
    select('role','全部职责',['坦克','治疗','输出'])+select('path','全部获取途径',list.map(r=>r.sourceType))+add('gear','新增装备建议'));
  const pageSize = 16;
  const table = rows.length ? '<div class="table-scroll"><table class="data gear-results"><thead><tr><th>装备 / 部位</th><th>去哪里拿</th><th>属性摘要</th></tr></thead>'+
    '<tbody>'+pageRows(rows,gearRow,pageSize)+'</tbody></table></div>'+pager(rows.length,pageSize) : none('没有符合这些条件的装备。');
  return head('装备提升','点装备名可查看完整属性、获取地点和代价。')+
    '<div class="gear-directions" role="group" aria-label="获取顺序">'+choices+'</div>'+controls+
    box('装备清单',table,rows.length.toLocaleString()+' 条建议');
}
function gearItem(r) {
  const benefit = str(r.benefit);
  const comparison = r.comparison && benefit.endsWith(r.comparison) ? r.comparison : '';
  const mainBenefit = comparison ? benefit.slice(0,-comparison.length) : benefit;
  const attributes = '<div class="gear-detail-body">'+(mainBenefit?'<p class="gear-primary">'+esc(mainBenefit)+'</p>':'')+
    (comparison?'<p class="gear-comparison">'+esc(comparison)+'</p>':'')+facts(r,['slot','level','equipLevel','classes','roles'])+'</div>';
  const acquisition = '<div class="gear-detail-body"><p class="gear-primary">'+val(r.location)+'</p>'+
    '<p class="gear-cost">'+val(r.cost)+'</p>'+source(r.source)+' '+edit('gear',r.id)+'</div>';
  return head(r.name,'','gear')+'<div class="gear-details">'+box('装备属性',attributes,r.quality||'')+
    box('获取方式与代价',acquisition,[gearDirection(r),r.sourceType].filter(Boolean).join(' · '))+'</div>';
}
function rank(r){return r.priority?(r.priority==='顺路获取'?0:1):(['任务奖励','五人本掉落'].includes(r.sourceType)?0:1)}
function milestoneRow(row, targetId) {
  const id = String(row.id), checked = !!milestones[id];
  const route = index.routes.get(String(row.routeId)), dungeon = index.dungeons.get(String(row.dungeonId));
  const quests = itineraryQuests(row.questIds);
  const visibleQuests = row.revealQuestLinks && quests ? '<div class="it-quests">'+quests+'</div>' : '';
  const level = !row.min ? '' : row.levelLabel ? row.levelLabel+' '+row.min+' 级' : row.min+' 级可接';
  const links = (route?'<a href="'+href('route',route.id)+'">'+esc(route.zone || route.name)+'路线</a>':'')+
    (dungeon?'<a href="'+href('dungeon',dungeon.id)+'">'+esc(dungeon.name)+'任务</a>':'')+(visibleQuests?'':quests);
  return '<article class="must-row'+(checked?' is-complete':'')+'" data-must-id="'+esc(id)+'">'+
    '<input id="must-'+esc(id)+'" type="checkbox" data-must="'+esc(id)+'" aria-label="完成 '+esc(row.name)+'"'+(checked?' checked':'')+'>'+
    '<div class="must-copy"><label for="must-'+esc(id)+'"><strong>'+esc(row.name)+'</strong></label>'+
    '<span class="must-meta">'+esc([level,row.category].filter(Boolean).join(' · '))+'</span>'+
    '<p>'+esc(row.objective)+'</p>'+visibleQuests+
    '<details class="must-more" data-reading-detail="must-'+esc(id)+'"'+(id===targetId?' open':'')+
    '><summary>收益、前置与出处</summary><dl class="it-locations">'+
    (row.why?'<dt>收益</dt><dd>'+esc(row.why)+'</dd>':'')+
    (row.prereq?'<dt>前置</dt><dd>'+esc(row.prereq)+'</dd>':'')+
    '</dl>'+(links?'<div class="it-quests">'+links+'</div>':'')+source(row.source,'核对资料')+'</details></div></article>';
}

function milestonePage(targetId) {
  const rows = base.checklist, query = (filter.query || '').trim();
  const stages = [...new Set(rows.map(row=>row.stage))];
  const complete = rows.filter(row=>milestones[row.id]).length;
  const sections = stages.filter(stage=>!filter.stage || filter.stage===stage).map(stage=>{
    const visible = rows.filter(row=>row.stage===stage && (!filter.pending || !milestones[row.id]) &&
      (!query || contains([row.name,row.category,row.objective,row.prereq,row.why],query) ||
        (row.revealQuestLinks && row.questIds?.some(id=>contains(index.quests.get(id)?.name,query)))));
    return visible.length ? '<section class="must-stage"><h2>'+esc(stage)+'</h2>'+
      visible.map(row=>milestoneRow(row,targetId)).join('')+'</section>' : '';
  }).join('');
  return head(titles.checklist,'按阶段勾掉已办事项。下次用这台设备和浏览器打开，可以接着做。')+
    '<div class="must-tally"><strong>已完成 '+complete+' / '+rows.length+' 项</strong>'+
    '<progress aria-label="满级必做事项完成情况" value="'+complete+'" max="'+(rows.length||1)+'"></progress></div>'+
    toolbar(searchBox('查必做事项或奖励')+select('stage','全部阶段',stages)+pending())+
    (sections || none('当前条件下没有待显示的事项。'));
}

function sources(){return head('资料来源','任务、物品及掉落保留逐条链接，可在条目详情中打开。')+'<div class="box step"><h3>版本与收录范围</h3><p>国服「无限」，联盟 40–60 级。含与 40 级衔接的五人本及其分区。沿用团内已确认的副本任务顺序，按职业重新整理装备。地图路线为建议顺序，任务前置与角色可接条件以游戏日志为准。</p><ul class="sources"><li>'+source('https://wow.blizzard.cn/news/24315820/','《魔兽世界》无限 · 国服上线公告')+'</li><li>'+source('https://wuxianwow.com/','无限图鉴 wuxianwow.com · 国服客户端任务与物品')+'</li><li>'+source('https://gearinsight.app/wow/forever','GearInsight · 无限服装备、地下城与采集记录')+'</li><li>'+source('https://wx-wow.com/quests.html','无限服任务库 · NPC 接交位置与任务链')+'</li><li>'+source('https://github.com/fitzforge/polestar/releases/tag/data-v2026.11.2','Polestar · 无限服前置任务与可选引导数据')+'</li><li>'+source('https://wowkp.com/wowdb/forever.php','无限服插件资料库')+'</li></ul><div id="coverage"></div></div>'}
function missing(){return head('没有找到这个条目','可以回到总览，或按物品、任务和副本名称搜索。')+'<a class="btn" href="#home">返回总览</a>'}
function item(r,g) {
  if(!r) return missing();
  if(g==='gear') return gearItem(r);
  const dungeon = index.dungeons.get(r.dungeonId);
  const location = dungeon ? '<a href="'+href('dungeon',dungeon.id)+'">'+esc(r.dungeon)+'</a>' : val(r.dungeon);
  return head(r.name,'','dungeons')+'<section class="box item-sheet"><div class="section-head">'+icon('bag')+'<h2>'+esc(r.category||'掉落')+'</h2></div><div class="item-body"><dl class="facts"><dt>掉落地点</dt><dd>'+location+'</dd><dt>掉落来源</dt><dd>'+val(r.boss)+'</dd></dl>'+facts(r,['use','quality','slot','level','classes','roles','itemLevel','bind','evidence'])+'<div class="item-links">'+source(r.source)+' '+source(r.itemSource,'物品资料')+' '+edit(g,r.id)+'</div></div></section>';
}
let lastQuestScope='';
function render(){if(!db)return;
 const scope=JSON.stringify([current?.view,current?.id,current?.questChain?.key,filter,page]);
 const previousDetails=scope===lastQuestScope?[...app.querySelectorAll('[data-chain-id][open],[data-quest-detail][open]')].map(n=>n.dataset.chainId?'[data-chain-id="'+CSS.escape(n.dataset.chainId)+'"]':'[data-quest-detail="'+CSS.escape(n.dataset.questDetail)+'"]'):[];
 const readingDetails = scope===lastQuestScope ? new Map([...app.querySelectorAll('details[data-reading-detail]')].map(n=>[n.dataset.readingDetail,n.open])) : new Map();
 lastQuestScope=scope;
 let {view,id}=current||{view:'home',id:''};
 const main = {route:'routes',dungeon:'dungeons',map:'maps',quest:current?.parent?.section,item:id.startsWith('loot:')?'dungeons':'gear'}[view] || view;
 app.dataset.section = main;
 document.querySelectorAll('.top nav a').forEach(a=>{
   const active = a.hash === href(main);
   a.classList.toggle('active', active);
   if(active) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current');
 });
 let html;
 switch(view) {
   case 'home': html=home(); break;
   case 'routes': html=routeListing(); break;
   case 'dungeons': html=dungeonListing(); break;
   case 'maps': html=mapLoadError ? head('副本地图','地图暂时无法载入，请刷新重试。') : mapListing(); break;
   case 'map': html=mapLoadError ? head('副本地图','地图暂时无法载入，请刷新重试。','maps') : mapPage(index.dungeons.get(id)); break;
   case 'route': html=route(index.routes.get(id)); break;
   case 'dungeon': html=dungeon(index.dungeons.get(id)); break;
   case 'checklist': html=milestonePage(id); break;
   case 'gear': html=gearPage(); break;
   case 'talents': html=head('天赋模拟器','')+'<div class="talent-tool" id="talent-tool"><p role="status">正在读取无限服职业天赋…</p></div>'; break;
   case 'sources': html=sources(); break;
   case 'quest': {
     const q=index.quests.get(id);
     const parent=current.parent;
     const action=(current.fromLink?'返回':'查看')+titles[parent.section];
     const back='<a class="btn quest-return" href="'+esc(parent.hash)+'">'+icon(parent.section==='routes'?'map':parent.section==='dungeons'?'keep':'flag')+esc(action)+'</a>';
     const entry=current.questChain;
     html=q?head(q.name,'',parent.section,parent)+back+(entry
       ? '<div class="box" data-search-quest-chain>'+questChainRow(entry)+'</div>'
       : questStepContext(q)+'<div class="box">'+qrow(q)+'</div>'):missing();
     break;
   }
   case 'item': {
     const cut=id.indexOf(':'), g=id.slice(0,cut);
     html=item(index[g]?.get(id.slice(cut+1)),g);
     break;
   }
   default: html=missing();
 }
 closeTalentPlanner?.();
 closeTalentPlanner=null;
 app.innerHTML=view==='home'?html:'<div class="wrap page">'+html+'</div>';
 if (view==='talents') openTalentPlanner(app.querySelector('#talent-tool'));
 for(const [key,open] of readingDetails){
   const detail=app.querySelector('details[data-reading-detail="'+CSS.escape(key)+'"]');
   if(detail) setReadingDetail(detail,open);
 }
 for(const selector of previousDetails){const detail=$(selector,app);if(detail)detail.open=true}
 for(const input of app.querySelectorAll('[data-chain-check][data-mixed]'))input.indeterminate=true;
 if(view==='quest'&&!current.questChain&&$('details',app))$('details',app).open=true;document.querySelectorAll('select[data-f]').forEach(n=>n.value=filter[n.dataset.f]||'');if(view==='sources'&&base.coverage){$('#coverage').innerHTML='<h3>收录说明</h3>'+base.coverage.map(x=>'<p>'+esc(x)+'</p>').join('')}document.title=(view==='home'?'':($('.page h1')?.textContent||'资料')+' · ')+'反内卷与劳动法普法'}
function setFilter(key,value){filter[key]=value;page=1;render()}
function filterFromSearch(input) {
 const key=input.dataset.f;
 if(!key || input.type!=='search' || filter[key]===input.value) return;
 const pos=input.selectionStart;
 setFilter(key,input.value);
 const field=app.querySelector('[data-f="'+CSS.escape(key)+'"]');
 field?.focus({preventScroll:true});
 field?.setSelectionRange(pos,pos);
}
app.addEventListener('compositionend',e=>filterFromSearch(e.target));
app.addEventListener('input',e=>{if(!e.isComposing)filterFromSearch(e.target)});
app.addEventListener('change',e=>{
 const input=e.target;
 if(input.dataset.must){
   const id=input.dataset.must;
   if(input.checked) milestones[id]=true; else delete milestones[id];
   try {localStorage.setItem(milestoneKey,JSON.stringify(milestones));} catch {notify('当前浏览器无法保存，下次打开时需重新勾选。');}
   render();
   app.querySelector('[data-must="'+CSS.escape(id)+'"]')?.focus({preventScroll:true});
 }else if(input.dataset.q || input.hasAttribute('data-chain-check')){
   let targets=[input];
   if(input.hasAttribute('data-chain-check')){
     const steps=[...input.closest('.quest-chain-row').querySelectorAll('[data-q]:not([data-context-step])')];
     const required=steps.filter(step=>!step.hasAttribute('data-optional'));
     targets=required.length?required:steps;
   }
   for(const step of targets){
     if(input.checked)done[step.dataset.q]=true;
     else delete done[step.dataset.q];
   }
   try{localStorage.setItem(storeKey,JSON.stringify(done))}catch{notify('浏览器未允许保存，进度仅在本次打开期间有效。')}
   render();
   const attribute=input.dataset.q?'data-q':'data-chain-check';
   app.querySelector('['+attribute+'="'+CSS.escape(input.getAttribute(attribute))+'"]')?.focus({preventScroll:true});
 }else if(input.dataset.f&&input.type!=='search'){
   setFilter(input.dataset.f,input.type==='checkbox'?input.checked:input.value);
   app.querySelector('[data-f="'+CSS.escape(input.dataset.f)+'"]')?.focus({preventScroll:true});
 }
});
window.addEventListener('storage',e=>{
 if(e.key===storeKey){try{done=JSON.parse(e.newValue||'{}');render()}catch{}}
 if(e.key===milestoneKey || e.key===null){try{milestones=readMilestones(e.newValue);render()}catch{}}
 if(e.key===sizePreference)applyTextSize(e.newValue==='1');
});
document.body.addEventListener('click',e=>{
 const n=e.target.closest('button');
 if(!n)return;
 if(n.dataset.routeJump){
   const row=app.querySelector('[data-route-target="'+CSS.escape(n.dataset.routeJump)+'"]');
   openQuestStep(row,n.dataset.focusStep);
   return;
 }
 if(n.hasAttribute('data-tab')){
   filter={tab:n.dataset.tab};
   page=1;render();
   app.querySelector('[data-tab="'+CSS.escape(n.dataset.tab)+'"]')?.focus({preventScroll:true});
 }
 if(n.hasAttribute('data-pick-filter')){
   setFilter(n.dataset.pickFilter,n.dataset.value);
   app.querySelector('[data-pick-filter="'+CSS.escape(n.dataset.pickFilter)+'"][data-value="'+CSS.escape(n.dataset.value)+'"]')?.focus({preventScroll:true});
 }
 if(n.dataset.pg){
   page+=Number(n.dataset.pg);render();
   const results=app.querySelector('.pager')?.parentElement;
   if(results){results.setAttribute('tabindex','-1');results.focus({preventScroll:true});results.scrollIntoView({block:'start'});}
 }
 if(n.dataset.item)location.hash=groupLink(n.dataset.item,n.dataset.id);


});
function searchQuestEntries(query) {
  const nameRank=(name,term)=>{
    const text=String(name??'').toLowerCase();
    if(text===term)return 0;
    return text.startsWith(term)?1:text.includes(term)?2:Infinity;
  };
  const term=query.trim().toLowerCase();
  if(!term)return [];
  const qualifier=term.match(/^(.+?)[（(]([^（）()]+)[）)]$/u);
  return routeQuestGroups(allQuests).flatMap(({chain,steps})=>{
    let matched, stepRank=Infinity;
    for(const q of steps){
      const names=[q.name,...(q.aliases||[])];
      const variant=qualifier && names.some(name=>nameRank(name,qualifier[1].trim())===0) &&
        contains([chain?.stepLabels?.[q.id],q.start,q.end,q.zone],qualifier[2].trim());
      const rank=variant?0:Math.min(...names.map(name=>nameRank(name,term)));
      if(rank>=stepRank)continue;
      matched=q;
      stepRank=rank;
    }
    const rank=Math.min(stepRank,nameRank(chain?.name,term));
    if(!Number.isFinite(rank))return [];
    const target=matched || steps.find(q=>!done[q.id] && !isOptionalStep(chain,q)) || steps[0];
    return [{chain,target,rank}];
  }).sort((a,b)=>a.rank-b.rank);
}
function openSearch() {
  if (!db) return;
  modalOpen('搜索手册','<input id="global-search" type="search" placeholder="输入任务、地图、副本、装备或必做事项" aria-label="搜索手册"><div id="hits"></div>');
  const input=$('#global-search'), hits=$('#hits');
  input.focus();
  const hit=(url,tag,name,detail)=>'<a class="hit" href="'+esc(url)+'"><small>'+esc(tag)+'</small><span>'+esc(name)+' <span class="meta">'+val(detail)+'</span></span></a>';
  function run() {
    const query=input.value.trim();
    if(!query){hits.innerHTML='<p class="footnote">可按名称查找，例如「黑石深渊」或「河林」。</p>';return}
    const found = base.checklist.filter(r=>contains([r.name,r.category,r.objective,r.stage],query)).slice(0,8)
      .map(r=>'<a class="hit" href="'+href('checklist',r.id)+'"><small>满级必做</small><span>'+esc(r.name)+' <span class="meta">'+esc(r.stage)+'</span></span></a>');
    if(contains(titles.checklist,query)) found.unshift('<a class="hit" href="#checklist"><small>手册</small><span>'+titles.checklist+'</span></a>');
    if(base.maps?.length) found.push(...mapSearchHits(query));
    for(const [group,tag] of [['routes','路线'],['dungeons','副本'],['quests','任务'],['gear','提升'],['loot','掉落']]){
      if(group==='quests'){
        const matches=searchQuestEntries(query).filter(({rank},i)=>rank===0 || i<10);
        for(const {chain,target} of matches){
          const step=chain?.stepLabels?.[target.id];
          const detail=[...(chain?['打开「'+target.name+'」',step]:[target.zone]),
            target.pendingCondition?'接取待核':''].filter(Boolean).join(' · ');
          found.push(hit(questHref(target.id,undefined,!!chain),chain?'任务链':tag,chain?.name||target.name,detail));
        }
      }else{
        for(const row of db[group].filter(r=>contains(displayName(r),query)).slice(0,10)){
          found.push(hit(groupLink(group,row.id),tag,displayName(row),row.zone||row.dungeon||row.location));
        }
      }
    }
    hits.innerHTML=found.join('')||none('没有找到这个名称。');
  }
  hits.onclick=e=>{
    const link=e.target.closest('a.hit');
    if(!link)return;
    modal.close();
    if(current?.questChain && link.hash===location.hash)
      openQuestStep(app.querySelector('[data-search-quest-chain]'),current.id);
  };
  input.oninput=run;
  run();
}
$('#search-open').onclick=openSearch;document.addEventListener('keydown',e=>{if(e.key==='/'&&!modal.open&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){e.preventDefault();openSearch()}});
async function loadCollection(group) {
  const response = await fetch('./data/' + group + '.json?v=1c7416e35861');
  if (!response.ok) throw Error('资料暂时无法载入');
  return [group, await response.json()];
}
(async()=>{
  try {
    const [data, editorial] = await Promise.all([
      Promise.all([...groups,'coverage','maps','itinerary','checklist'].map(loadCollection)),
      editorialReader.read()
    ]);
    base = Object.fromEntries(data);
    changes = editorial.changes;
    const notice = document.getElementById('editorial-notice');
    notice.textContent = editorial.notice;
    notice.hidden = !editorial.notice;
    overlay();
    window.addEventListener('hashchange',navigate);
    navigate();
    if(readError)notify('浏览器未允许保存勾选记录。');
  } catch(err) {
    app.innerHTML='<div class="wrap page"><h1>手册暂未载入</h1><p>'+esc(err.message)+'</p><button class="btn" id="retry">重新加载</button></div>';
    $('#retry').onclick=()=>location.reload();
  }
})();
