'use strict';
const $ = (s, root=document) => root.querySelector(s);
const app = $('#app'), modal = $('#modal');
const groups = ['routes','quests','dungeons','loot','gear'];
const titles = {home:'总览',routes:'练级路线',dungeons:'五人副本',gear:'装备提升',progress:'任务进度',sources:'资料来源'};
const labels = {name:'名称',id:'编号',zone:'地图',min:'起始等级',max:'结束等级',level:'等级',start:'接取',end:'交付',objective:'完成目标',prereq:'前置条件',reward:'奖励',classes:'职业',roles:'职责',source:'资料链接',summary:'说明',extra:'补漏任务',steps:'路线步骤',dungeon:'副本',boss:'掉落来源',category:'分类',slot:'部位',use:'用途或属性',location:'获取地点',sourceType:'获取途径',benefit:'提升',cost:'代价',quality:'品质',itemId:'物品编号',equipLevel:'装备需求等级',priority:'获取顺序',evidence:'掉落依据',bind:'绑定类型',itemLevel:'物品等级'};
const portraits={map:'<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16 M15 5v16"/>',keep:'<path d="M3 21V7h3v3h3V4h6v6h3V7h3v14z M9 21v-4a3 3 0 0 1 6 0v4"/>',bag:'<path d="M5 10h14l1 11H4z M8 10V7a4 4 0 0 1 8 0v3"/>',flag:'<path d="M5 22V3m0 1c5-4 9 4 15 0v10c-6 4-10-4-15 0"/>',search:'<circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/>',check:'<path d="m3 12 5 5L20 5"/>'};
function icon(name){return '<i aria-hidden="true"><svg viewBox="0 0 24 24">'+(portraits[name]||'')+'</svg></i>'}
document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const str=s=>Array.isArray(s)?s.join('、'):String(s??'');
const contains=(s,q)=>str(s).toLowerCase().includes(q.toLowerCase());
const safeUrl=s=>{try{let u=new URL(s);return ['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''}};
const source=(url,txt='查资料')=>safeUrl(url)?'<a class="source" href="'+esc(safeUrl(url))+'" target="_blank" rel="noopener noreferrer">'+esc(txt==='查资料'&&String(url).includes('wuxianwow.com/')?'无限图鉴 wuxianwow.com':txt)+'</a>':'';
const href=(type,id='')=>'#'+type+(id?'/'+encodeURIComponent(String(id)):'');
const val=(s)=>s===undefined||s===null||s===''?'':esc(str(s));
const range=r=>r.min&&r.max&&r.min!==r.max?r.min+'–'+r.max:r.min||r.max||'—';
let base,db,changes={},filter={},page=1,done={},index={},allQuests=[],current,readError=false;
const pageDirectory = new URL('./', document.baseURI).pathname;
const storeKey = 'alliance-atlas/quests/v1:' + pageDirectory;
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
 for(const quest of allQuests){
   for(const id of new Set([quest.parent,...(quest.parents||[])].filter(Boolean).map(String))){
     const dungeon=index.dungeons.get(id);
     if(dungeon&&!dungeon.quests.includes(quest.id))dungeon.quests.push(quest.id);
   }
 }
}
function groupLink(g,id){if(g==='quests')return href('quest',id);if(g==='loot'||g==='gear')return href('item',g+':'+id);return href(g==='routes'?'route':'dungeon',id)}
function navigate(){const raw=location.hash.slice(1).split('/');let id;try{id=decodeURIComponent(raw.slice(1).join('/'))}catch{id=''}const next={view:raw[0]||'home',id};if(current?.view!==next.view||current?.id!==id){filter=next.view==='progress'?{pending:true}:{};page=1}current=next;if(modal.open)modal.close();render();window.scrollTo({top:0,behavior:'instant'})}
const edit = () => '';
const add = () => '';
function head(title,subtitle,section=''){return '<div class="crumb"><a href="#home">手册总览</a> &nbsp; / &nbsp; '+(section?'<a href="'+href(section)+'">'+titles[section]+'</a> &nbsp; / &nbsp; ':'')+esc(title)+'</div><h1>'+esc(title)+'</h1>'+(subtitle?'<p class="lead">'+esc(subtitle)+'</p>':'')}
function box(title,content,count=''){return '<section class="box"><div class="section-head"><h2>'+esc(title)+'</h2><small>'+esc(count)+'</small></div>'+content+'</section>'}
function panel(title,en,ic,section,rows){return '<section class="panel"><div class="panel-head"><span class="panel-mark">'+icon(ic)+'</span><div><div class="folio">'+en+'</div><h2>'+title+'</h2></div><a class="more" href="'+href(section)+'">查看全部</a></div>'+rows+'</section>'}
function row(type,r,detail){const title=esc(r.name);return '<a class="list-row" href="'+href(type,r.id)+'"><span class="level">'+esc(range(r))+'</span><span><strong>'+title+'</strong><small>'+esc(r.zone||'联盟')+'</small></span><span class="row-end">'+esc(detail)+'</span></a>'}
function home(){let routes=db.routes,dungeons=db.dungeons;const sample=(rows,n)=>rows.length<=n?rows:Array.from({length:n},(_,i)=>rows[Math.round(i*(rows.length-1)/(n-1))]);const picks=sample(routes,5),instances=sample(dungeons,5);return '<section class="hero"><div class="wrap"><div class="overline">魔兽世界 · 国服无限</div><h1>联盟远征手册</h1><p>40–60 级联盟练级路线、五人本任务与全职业装备。</p><div class="actions"><a class="btn gold" href="#routes">'+icon('map')+'按等级找路线</a><a class="btn" href="#dungeons">'+icon('keep')+'按副本查资料</a></div></div></section><div class="wrap"><div class="band"><span>'+icon('map')+'<b>'+routes.length+'</b> 条路线</span><span>'+icon('keep')+'<b>'+dungeons.length+'</b> 个副本及分区</span><span>'+icon('bag')+'<b>'+db.loot.length.toLocaleString()+'</b> 条掉落记录</span><span>'+icon('check')+'<a href="#progress">我的任务进度</a></span></div><div class="dashboard">'+panel('练级路线','LEVELING ROUTES','map','routes',picks.map(r=>row('route',r,(r.steps||[]).length+' 个路段')).join(''))+panel('五人副本','DUNGEON INDEX','keep','dungeons',instances.map(d=>row('dungeon',d,(d.quests||[]).length+' 项任务')).join(''))+'</div></div>'}
function option(v,label){return '<option value="'+esc(v)+'">'+esc(label??v)+'</option>'}
function select(key,caption,values){const arr=[...new Set(values.filter(v=>v!==''&&v!=null))];return '<select aria-label="'+esc(caption)+'" data-f="'+key+'">'+option('',caption)+arr.map(v=>option(v)).join('')+'</select>'}
function searchBox(placeholder){return '<input type="search" aria-label="'+esc(placeholder)+'" placeholder="'+esc(placeholder)+'" data-f="query" value="'+esc(filter.query||'')+'">'}
function toolbar(content){return '<div class="toolbar">'+content+'</div>'}
function pageRows(rows,fn,size=36){page=Math.min(page,Math.max(1,Math.ceil(rows.length/size)));return rows.slice((page-1)*size,page*size).map(fn).join('')}
function pager(n,size=36){const max=Math.max(1,Math.ceil(n/size));return '<div class="pager"><span class="meta">'+n.toLocaleString()+' 条记录</span>'+(max>1?'<button class="minor" data-pg="-1" '+(page===1?'disabled':'')+'>上一页</button><span>'+page+' / '+max+'</span><button class="minor" data-pg="1" '+(page===max?'disabled':'')+'>下一页</button>':'')+'</div>'}
const none=(t='没有符合条件的记录。')=>'<p class="empty">'+esc(t)+'</p>';
const lvlSelect=()=>select('lev','全部等级',Array.from({length:21},(_,i)=>i+40));
function listing(kind){const isRoute=kind==='routes',list=db[kind];const rows=list.filter(r=>(!filter.query||contains([r.name,r.zone,r.summary],filter.query))&&(!filter.lev||Number(filter.lev)>=Number(r.min||0)&&Number(filter.lev)<=Number(r.max||60)));return head(titles[kind],isRoute?'按等级找到地图，沿路接取、完成和交付任务。':'进本前核对前置任务，按首领或物品名查掉落。')+toolbar(searchBox(isRoute?'查地图或路线':'查副本或所在地图')+lvlSelect()+add(kind,isRoute?'新增路线':'新增副本'))+'<div class="grid">'+(rows.map(r=>'<a class="tile" href="'+href(isRoute?'route':'dungeon',r.id)+'"><span class="level">'+esc(range(r))+'</span><h3>'+esc(r.name)+'</h3><small>'+esc(r.zone||'联盟')+' · '+(isRoute?(r.steps||[]).length+' 个路段':(r.quests||[]).length+' 项任务')+'</small></a>').join('')||none())+'</div>'}
function facts(r,keys){return '<dl class="facts">'+keys.filter(k=>str(r[k])!=='').map(k=>'<dt>'+esc(labels[k]||k)+'</dt><dd>'+val(r[k])+'</dd>').join('')+'</dl>'}
function qrow(q){const c=!!done[q.id];return '<div class="checkrow '+(c?'done':'')+'"><input type="checkbox" data-q="'+esc(q.id)+'" aria-label="完成 '+esc(q.name)+'" '+(c?'checked':'')+'><div style="flex:1;min-width:0"><details><summary><span>'+esc(q.name)+'</span>'+(current?.view==='dungeon'?'<span class="q-start">'+esc(q.start||'接取点待核')+'</span>':'')+'</summary>'+facts(q,['id','min','start','objective','end','prereq','reward','classes'])+source(q.source)+' '+(q.startSource?source(q.startSource,'接取依据'):'')+' '+(q.endSource?source(q.endSource,'交付依据'):'')+' '+(q.locationSource&&!q.startSource&&!q.endSource?source(q.locationSource,'接交位置'):'')+' '+edit('quests',q.id)+'</details><div class="quest-meta">'+[q.level?'Lv. '+q.level:'',q.zone,q.classes&&str(q.classes)!=='全职业'?str(q.classes):'',q.extra?'地图补漏':''].filter(Boolean).map(esc).join(' · ')+'</div></div></div>'}
function filterQs(rows){return rows.filter(q=>(!filter.pending||!done[q.id])&&(!filter.query||contains([q.name,q.zone,q.start,q.end,q.reward],filter.query))&&(!filter.zone||q.zone===filter.zone)&&fits(q.classes||'全职业',filter.cls))}
function pending(){return '<label class="inline-check"><input type="checkbox" data-f="pending" '+(filter.pending?'checked':'')+'>只看未完成</label>'}
function tabs(values,active){return '<div class="tabs">'+values.map(([k,n])=>'<button class="tab '+(active===k?'on':'')+'" data-tab="'+k+'">'+esc(n)+'</button>').join('')+'</div>'}
function nearbyNotes(s,quests){
 const anchors=(s.questIds||[]).map(id=>index.quests.get(String(id))).filter(Boolean);
 const stops=anchors.flatMap(q=>[q.start,q.end]).filter(v=>v&&!/待核|未收录|不详/.test(v));
 const npc=(place,zone)=>str(place).replace(/[（(][0-9.]+[,，] *[0-9.]+[）)]/g,'').replace(zone,'').replace(/^[ ·，,]+|[ ·，,]+$/g,'').trim();
 const coords=place=>{const m=str(place).match(/[（(]([0-9.]+)[,，] *([0-9.]+)[）)]/);return m?[Number(m[1]),Number(m[2])]:null};
 const near=quests.filter(q=>q.extra&&!anchors.some(a=>a.id===q.id)&&q.start&&stops.some(stop=>{
  const a=coords(stop),b=coords(q.start);if(a&&b)return !!q.zone&&str(stop).includes(q.zone)&&str(q.start).includes(q.zone)&&Math.hypot(a[0]-b[0],a[1]-b[1])<=2;
  const name=npc(stop,q.zone);return name.length>=2&&name===npc(q.start,q.zone);
 }));
 return near.length?'<details class="nearby"><summary>经过接交点时可留意 · '+near.length+' 项</summary>'+near.map(q=>'<a href="'+href('quest',q.id)+'">'+esc(q.name)+'</a>').join(' · ')+'</details>':'';
}
function route(r){if(!r)return missing();const steps=r.steps||[],stepIds=[...new Set(steps.flatMap(s=>s.questIds||[]).map(String))];const nearZones=new Set(str(r.zone).split(/[、，,／/·]/).map(s=>s.trim()));const ids=new Set(stepIds);const inArea=allQuests.filter(q=>nearZones.has(q.zone)||ids.has(String(q.id)));const scope=filter.tab||'main';let rows=scope==='main'?stepIds.map(id=>index.quests.get(id)).filter(Boolean):inArea.filter(q=>q.extra||!ids.has(String(q.id)));rows=filterQs(rows);const stepHtml=steps.map(s=>'<article class="step"><h3>'+esc(s.title)+'</h3><p>'+esc(s.body)+'</p>'+(s.questIds||[]).slice(0,5).map(id=>{const q=index.quests.get(String(id));return q?'<a href="'+href('quest',q.id)+'">'+esc(q.name)+'</a> ':''}).join('')+nearbyNotes(s,inArea)+'</article>').join('');return head(r.name,r.summary,'routes')+'<div class="meta">等级 '+esc(range(r))+' · '+esc(r.zone)+' &nbsp; '+source(r.source)+' '+edit('routes',r.id)+'</div>'+tabs([['main','主路线任务'],['extra','地图补漏清单']],scope)+'<div class="split">'+box('行进顺序',stepHtml)+box(scope==='main'?'沿途任务':'回头补做',toolbar(searchBox('查任务或接取地点')+select('cls','全部职业',classOpts)+pending())+(pageRows(rows,qrow)||none())+pager(rows.length))+'</div>'}
function quality(q){const lookup={'普通':1,'优秀':2,'精良':3,'稀有':3,'史诗':4,'传说':5,'绿色':2,'蓝色':3,'紫色':4};return 'q'+(lookup[q]??Number(q))}
function lootTable(rows){if(!rows.length)return none();return '<div class="table-scroll"><table class="data"><thead><tr><th>物品</th><th>掉落来源</th><th>部位 / 分类</th><th>属性与用途</th></tr></thead><tbody>'+pageRows(rows,r=>'<tr><td><button class="detail-link '+quality(r.quality)+'" data-item="loot" data-id="'+esc(r.id)+'">'+esc(r.name)+'</button></td><td>'+val(r.boss)+'</td><td>'+val(r.slot||r.category)+'</td><td>'+val(r.use||r.roles||r.classes)+'</td></tr>')+'</tbody></table></div>'+pager(rows.length)}
const classOpts=['战士','圣骑士','猎人','潜行者','牧师','萨满祭司','法师','术士','德鲁伊'];
function fits(list,choice){if(!choice)return true;const v=str(list);if(!v)return false;const alias={'潜行者':['潜行者','盗贼'],'萨满祭司':['萨满'],'物理输出':['物理','近战','远程物理'],'法术输出':['法系','施法','法术'],'输出':['输出','近战','物理','远程','法系','法术'],'坦克':['坦克','防御'],'治疗':['治疗']};return /全职业|全部职业|全职责|通用/.test(v)||(alias[choice]||[choice]).some(a=>v.includes(a))}
function dungeon(d){if(!d)return missing();const tab=filter.tab||'quest',q=filterQs((d.quests||[]).map(id=>index.quests.get(String(id))).filter(Boolean)),pool=db.loot.filter(l=>l.dungeon===d.name||l.dungeonId===d.id);const equipment=pool.filter(l=>l.category==='装备'),other=pool.filter(l=>l.category!=='装备');let body;if(tab==='quest'){body=toolbar(searchBox('查任务或奖励')+select('cls','全部职业',classOpts)+pending()+add('quests','补一条副本任务',d.id))+'<div class="box">'+(pageRows(q,qrow)||none('目前没有已核实的匹配任务。'))+pager(q.length)+'</div>'}else{let rows=(tab==='equip'?equipment:other);const vals=rows.map(r=>r.boss);const filtered=rows.filter(r=>(!filter.query||contains([r.name,r.boss,r.use],filter.query))&&(!filter.boss||r.boss===filter.boss)&&(!filter.sub||(tab==='equip'?r.slot:r.category)===filter.sub)&&fits(r.classes,filter.cls));body=toolbar(searchBox('查物品、首领或用途')+select('boss','全部掉落来源',vals)+select('sub',tab==='equip'?'全部部位':'全部类别',rows.map(r=>tab==='equip'?r.slot:r.category))+(tab==='equip'?select('cls','全部职业',classOpts):'')+add('loot','补一条掉落',d.id))+'<div class="box">'+lootTable(filtered)+'</div>'}return head(d.name,d.summary,'dungeons')+'<div class="meta">等级 '+esc(range(d))+' · '+esc(d.zone)+' &nbsp; '+source(d.source)+' '+edit('dungeons',d.id)+'</div>'+tabs([['quest','副本任务 '+(d.quests||[]).length],['equip','装备掉落 '+equipment.length],['other','其他掉落 '+other.length]],tab)+body}
function gearPage(){const list=db.gear;const rows=list.filter(r=>(!filter.query||contains([r.name,r.location,r.slot,r.benefit],filter.query))&&fits(r.classes,filter.cls)&&fits(r.roles,filter.role)&&(!filter.path||r.sourceType===filter.path)&&(!filter.tier||(r.priority||(rank(r)?'专门获取':'顺路获取'))===filter.tier)&&(!filter.lev||!r.level||Number(r.level)<=Number(filter.lev))).sort((a,b)=>rank(a)-rank(b)||Number(b.level||0)-Number(a.level||0)||a.name.localeCompare(b.name,'zh'));return head('装备提升','先看任务奖励和五人本掉落，再比较值得专门刷、制造、冲声望或购买的装备。')+toolbar(searchBox('查装备、部位或地点')+lvlSelect()+select('cls','全部职业',classOpts)+select('role','全部职责',['坦克','治疗','输出'])+select('path','全部获取途径',list.map(r=>r.sourceType))+select('tier','全部获取顺序',['顺路获取','专门获取'])+add('gear','新增装备建议'))+'<div class="box table-scroll"><table class="data"><thead><tr><th>装备</th><th>获取途径</th><th>去哪里拿</th><th>提升与代价</th></tr></thead><tbody>'+pageRows(rows,r=>'<tr><td><button class="detail-link '+quality(r.quality)+'" data-item="gear" data-id="'+esc(r.id)+'">'+esc(r.name)+'</button><div class="meta">'+val(r.slot)+'</div></td><td>'+val(r.sourceType)+'<div class="meta">'+val(r.priority)+'</div></td><td>'+val(r.location)+'</td><td>'+val(r.benefit)+'<div class="meta">'+val(r.cost)+'</div></td></tr>')+'</tbody></table>'+(rows.length?'':none())+pager(rows.length)+'</div>'}
function rank(r){return r.priority?(r.priority==='顺路获取'?0:1):(['任务奖励','五人本掉落'].includes(r.sourceType)?0:1)}
function progress(){let rows=filterQs(allQuests);const count=allQuests.filter(q=>done[q.id]).length;return head('我的任务进度','只保存在当前浏览器。同一任务在路线、补漏清单和副本页共用一次勾选。')+'<div class="meta">已完成 '+count.toLocaleString()+' / '+allQuests.length.toLocaleString()+' 项</div>'+toolbar(searchBox('查任务、奖励、地点')+select('zone','全部地图',[...new Set(allQuests.map(r=>r.zone))].sort())+select('cls','全部职业',classOpts)+pending()+add('quests','新增任务'))+'<div class="box">'+(pageRows(rows,qrow)||none())+pager(rows.length)+'</div>'}
function sources(){return head('资料来源','任务、物品及掉落保留逐条链接，可在条目详情中打开。')+'<div class="box step"><h3>版本与收录范围</h3><p>国服「无限」，联盟 40–60 级。含与 40 级衔接的五人本及其分区。沿用团内已确认的副本任务顺序，按职业重新整理装备。地图路线为建议顺序，任务前置与角色可接条件以游戏日志为准。</p><ul class="sources"><li>'+source('https://wow.blizzard.cn/news/24315820/','《魔兽世界》无限 · 国服上线公告')+'</li><li>'+source('https://wuxianwow.com/','无限图鉴 wuxianwow.com · 国服客户端任务与物品')+'</li><li>'+source('https://gearinsight.app/wow/forever','GearInsight · 无限服装备、地下城与采集记录')+'</li><li>'+source('https://wx-wow.com/quests.html','无限服任务库 · NPC 接交位置')+'</li><li>'+source('https://wowkp.com/wowdb/forever.php','无限服插件资料库')+'</li></ul><div id="coverage"></div></div>'}
function missing(){return head('没有找到这个条目','可以回到总览，或按物品、任务和副本名称搜索。')+'<a class="btn" href="#home">返回总览</a>'}
function item(r,g){if(!r)return missing();return head(r.name,'',g==='gear'?'gear':'dungeons')+'<div class="box step">'+facts(r,g==='gear'?['level','equipLevel','priority','sourceType','location','benefit','cost','classes','roles','slot']:['dungeon','boss','category','slot','level','itemLevel','use','classes','roles','bind','evidence'])+source(r.source)+' '+edit(g,r.id)+'</div>'}
function render(){if(!db)return;let {view,id}=current||{view:'home',id:''};const main={route:'routes',dungeon:'dungeons',quest:'progress',item:'gear'}[view]||view;document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash===href(main)));let html;switch(view){case'home':html=home();break;case'routes':case'dungeons':html=listing(view);break;case'route':html=route(index.routes.get(id));break;case'dungeon':html=dungeon(index.dungeons.get(id));break;case'progress':html=progress();break;case'gear':html=gearPage();break;case'sources':html=sources();break;case'quest':{const q=index.quests.get(id);html=q?head(q.name,'','progress')+'<div class="box">'+qrow(q)+'</div>':missing();break}case'item':{const cut=id.indexOf(':');const g=id.slice(0,cut);html=item(index[g]?.get(id.slice(cut+1)),g);break}default:html=missing()}app.innerHTML=view==='home'?html:'<div class="wrap page">'+html+'</div>';if(view==='quest'&&$('details',app))$('details',app).open=true;document.querySelectorAll('select[data-f]').forEach(n=>n.value=filter[n.dataset.f]||'');if(view==='sources'&&base.coverage){$('#coverage').innerHTML='<h3>收录说明</h3>'+base.coverage.map(x=>'<p>'+esc(x)+'</p>').join('')}document.title=(view==='home'?'':($('.page h1')?.textContent||'资料')+' · ')+'联盟远征手册'}
function setFilter(key,value){filter[key]=value;page=1;render()}
app.addEventListener('input',e=>{if(e.target.type==='search'&&e.target.dataset.f){let n=e.target,key=n.dataset.f,pos=n.selectionStart;setFilter(key,n.value);let input=$('[data-f="'+key+'"]');input.focus();input.setSelectionRange(pos,pos)}});
app.addEventListener('change',e=>{const n=e.target;if(n.dataset.q){if(n.checked)done[n.dataset.q]=true;else delete done[n.dataset.q];try{localStorage.setItem(storeKey,JSON.stringify(done))}catch{notify('浏览器未允许保存，进度仅在本次打开期间有效。')}if(filter.pending||current.view==='progress')render();else n.closest('.checkrow')?.classList.toggle('done',n.checked)}else if(n.dataset.f && n.type!=='search')setFilter(n.dataset.f,n.type==='checkbox'?n.checked:n.value)});
window.addEventListener('storage',e=>{if(e.key===storeKey){try{done=JSON.parse(e.newValue||'{}');render()}catch{}}});
document.body.addEventListener('click',e=>{const n=e.target.closest('button');if(!n)return;if(n.hasAttribute('data-tab')){filter={tab:n.dataset.tab};page=1;render()}if(n.dataset.pg){page+=Number(n.dataset.pg);render()}if(n.dataset.item){location.hash=groupLink(n.dataset.item,n.dataset.id)}});
function openSearch(){if(!db)return;modalOpen('搜索手册','<input id="global-search" type="search" placeholder="输入任务、地图、副本或装备名称" aria-label="搜索手册"><div id="hits"></div>');const n=$('#global-search');n.focus();function run(){const q=n.value.trim();if(!q){$('#hits').innerHTML='<p class="footnote">可按名称查找，例如「黑石深渊」或「河林」。</p>';return}let found=[];for(const [g,tag] of [['routes','路线'],['dungeons','副本'],['quests','任务'],['gear','提升'],['loot','掉落']]){for(const r of db[g].filter(r=>contains(r.name,q)).slice(0,10)){found.push('<a class="hit" href="'+groupLink(g,r.id)+'"><small>'+tag+'</small><span>'+esc(r.name)+' <span class="meta">'+val(r.zone||r.dungeon||r.location)+'</span></span></a>')}}$('#hits').innerHTML=found.join('')||none('没有找到这个名称。')}n.oninput=run;run()}
$('#search-open').onclick=openSearch;document.addEventListener('keydown',e=>{if(e.key==='/'&&!modal.open&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){e.preventDefault();openSearch()}});
async function openHandbook() {
  try {
    const names = [...groups, 'coverage'];
    const baseEntries = Promise.all(names.map(async name => {
      const response = await fetch('./data/' + name + '.json');
      if (!response.ok) throw new Error('资料暂时无法读取。');
      return [name, await response.json()];
    }));
    const [entries, editorial] = await Promise.all([baseEntries, editorialReader.read()]);
    base = Object.fromEntries(entries);
    changes = editorial.changes;
    const notice = document.getElementById('editorial-notice');
    notice.textContent = editorial.notice;
    notice.hidden = !editorial.notice;
    overlay();
    window.addEventListener('hashchange', navigate);
    navigate();
    if (readError) notify('浏览器未允许保存任务进度。');
  } catch (error) {
    app.innerHTML = '<div class="wrap page"><h1>手册暂未载入</h1><p>' + esc(error.message) + '</p><button class="btn" id="retry">重新加载</button></div>';
    $('#retry').onclick = () => location.reload();
  }
}
openHandbook();
