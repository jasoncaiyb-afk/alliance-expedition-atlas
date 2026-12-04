'use strict';

const mapObjectUrls = new Map();

function mapImageUrl(id, thumbnail = false) {
  const file = id + (thumbnail ? '.thumb' : '') + '.webp';
  if (!window.offlineMapFiles) return './maps/' + encodeURIComponent(file);
  if (!mapObjectUrls.has(file)) {
    const bytes = Uint8Array.from(atob(window.offlineMapFiles[file]), c => c.charCodeAt(0));
    mapObjectUrls.set(file, URL.createObjectURL(new Blob([bytes], {type:'image/webp'})));
  }
  return mapObjectUrls.get(file);
}

function mapRecord(id) {
  return base.maps?.find(map => map.id === id);
}

function dungeonMapSection(d) {
  const map = mapRecord(d.id);
  if (!map) return '';
  return '<details class="dungeon-inline-map" data-reading-detail="instance-map"><summary class="dungeon-map-link">' +
    '<img src="' + esc(mapImageUrl(d.id,true)) + '" alt="" width="128" height="78">' +
    '<span><strong>' + esc(d.name) + '地图</strong><small>' + esc(map.note) + '</small></span>' +
    '<b class="show-map">展开地图</b><b class="hide-map">收起地图</b></summary>' +
    mapReader(d,map) + '<a class="map-permalink" href="' + href('map',d.id) + '">打开独立地图页</a></details>';
}

function mapListing() {
  const maps = db.dungeons.filter(d => mapRecord(d.id));
  const query = filter.query?.trim() || '';
  const matches = maps.filter(d =>
    contains([displayName(d), d.zone, mapRecord(d.id).note],query) &&
    (!filter.lev || (d.min <= Number(filter.lev) && d.max >= Number(filter.lev)))
  );
  const cards = matches.map(d =>
    '<a class="map-card" href="' + href('map',d.id) + '">' +
      '<img loading="lazy" decoding="async" src="' + esc(mapImageUrl(d.id,true)) + '" alt="" width="600" height="285">' +
      '<div class="map-card-copy"><span>' + esc(d.zone) + '</span><strong>' + esc(displayName(d)) + '</strong>' +
      '<b class="map-level">' + esc(range(d)) + ' 级</b></div></a>'
  ).join('');
  const intro = '按站内推荐等级，50–60 级可打的副本都收在这里。厄运之槌按三翼分图，斯坦索姆按正门和侧门分图。';
  return head('副本地图',intro) +
    toolbar(searchBox('搜副本、分区或地区') + select('lev','全部等级',Array.from({length:11},(_,i) => i+50)) +
    '<span class="map-count" role="status">' + matches.length + ' 张地图</span>') +
    (cards ? '<div class="map-grid">' + cards + '</div>' : none('没有符合条件的副本地图。'));
}

function mapPage(d) {
  const map = d && mapRecord(d.id);
  if (!map) return missing();
  return head(displayName(d),'','maps') +
    '<div class="map-meta"><b>' + esc(range(d)) + ' 级</b><span>' + esc(d.zone) + '</span>' +
    '<a href="' + href('dungeon',d.id) + '">查看副本任务与掉落</a></div>' +
    '<p class="map-intro">' + esc(map.note) + '</p>' + mapReader(d,map);
}

function mapReader(d,map) {
  const toc = (map.steps || []).map(step => '<li>' + esc(step) + '</li>').join('');
  const sources = [...new Set([map.source,...(map.sources || [])].filter(Boolean))];
  const references = sources.filter(safeUrl).map(url => {
    const site = new URL(url).hostname.replace(/^www\./,'');
    return source(url,site);
  }).join(' ');
  const img = esc(mapImageUrl(d.id));
  return '<section class="map-frame" aria-label="副本地形与路线">' +
    '<div class="map-controls"><div class="map-zoom" role="group" aria-label="地图缩放">' +
    '<button type="button" data-map-size="fit">全图</button>' +
    '<button type="button" data-map-size="out" aria-label="缩小地图">−</button>' +
    '<button type="button" data-map-size="in" aria-label="放大地图">＋</button>' +
    '<button type="button" data-map-size="original">原图尺寸</button></div>' +
    '<span class="map-scale" role="status">全图</span><a data-map-download href="' + img + '" download="' + esc(d.name) + '-副本地图.webp">保存地图</a></div>' +
    '<div class="map-window" tabindex="0" role="region" aria-label="地图画布，放大后可滚动或拖动" style="--map-ratio:' + (map.width / map.height).toFixed(5) + '">' +
    '<div class="map-sheet"><img loading="lazy" draggable="false" src="' + img + '" width="' + Number(map.width) +
    '" height="' + Number(map.height) + '" alt="' + esc(d.name + '地形及行进路线，文字走法见图下方') + '"></div></div></section>' +
    '<div class="map-reading"><section><h2>路线怎么走</h2><ol>' + toc + '</ol></section>' +
    (references ? '<aside><h2>地图资料</h2>' + references + '</aside>' : '') + '</div>';
}

function mapSearchHits(query) {
  return db.dungeons.filter(d => mapRecord(d.id) && contains(displayName(d) + '副本地图',query))
    .map(d => '<a class="hit" href="' + href('map',d.id) + '"><small>地图</small><span>' +
      esc(displayName(d)) + ' <span class="meta">' + esc(range(d)) + ' 级</span></span></a>');
}

function zoomMap(frame, mode, position) {
  const canvas = frame.querySelector('.map-window'), img = canvas.querySelector('img');
  const naturalWidth = Number(img.getAttribute('width'));
  const naturalHeight = Number(img.getAttribute('height'));
  const before = img.getBoundingClientRect();
  const bounds = canvas.getBoundingClientRect();
  const point = position || [bounds.left + canvas.clientWidth/2, bounds.top + canvas.clientHeight/2];
  const x = (point[0] - before.left) / before.width, y = (point[1] - before.top) / before.height;
  const fit = Math.min(canvas.clientWidth, canvas.clientHeight * naturalWidth / naturalHeight);
  const width = mode === 'original' ? naturalWidth :
    mode === 'fit' ? fit : Math.min(naturalWidth * 2, Math.max(fit, before.width * (mode === 'in' ? 1.65 : 1 / 1.65)));
  const fitted = width <= fit + 1;
  img.style.width = fitted ? '' : Math.round(width) + 'px';
  canvas.classList.toggle('is-zoomed',!fitted);
  const after = img.getBoundingClientRect();
  canvas.scrollLeft += after.left + x * after.width - point[0];
  canvas.scrollTop += after.top + y * after.height - point[1];
  frame.querySelector('.map-scale').textContent = fitted ? '全图' : Math.round(width * 100 / naturalWidth) + '%';
}

document.addEventListener('click', event => {
  const control = event.target.closest('[data-map-size]');
  if (control) zoomMap(control.closest('.map-frame'),control.dataset.mapSize);
  const download=event.target.closest('[data-map-download]');
  if (download && mapAssetRoot) {
    event.preventDefault();
    fetch(download.href).then(response=>{
      if(!response.ok)throw Error();
      return response.blob();
    }).then(file=>{
      const link=document.createElement('a');
      link.href=URL.createObjectURL(file);
      link.download=download.download;
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    }).catch(()=>notify('地图暂时无法保存，请重试。'));
  }
});

document.addEventListener('dblclick', event => {
  const canvas = event.target.closest('.map-window');
  if (!canvas) return;
  event.preventDefault();
  zoomMap(canvas.closest('.map-frame'),'in',[event.clientX,event.clientY]);
});

document.addEventListener('pointerdown', event => {
  const canvas = event.target.closest('.map-window.is-zoomed');
  if (!canvas || event.pointerType !== 'mouse' || event.button !== 0) return;
  const x=event.clientX, y=event.clientY, left=canvas.scrollLeft, top=canvas.scrollTop;
  canvas.setPointerCapture(event.pointerId);
  const pan = move => {
    canvas.scrollLeft = left + x - move.clientX;
    canvas.scrollTop = top + y - move.clientY;
  };
  canvas.addEventListener('pointermove',pan);
  canvas.addEventListener('lostpointercapture',() => canvas.removeEventListener('pointermove',pan),{once:true});
});
