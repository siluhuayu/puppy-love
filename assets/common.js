/* ============================================================
   🦌❤️🐶 · 站点公共脚本
   导航渲染 / IndexedDB 存储 / 照片压缩 / 提示条 / 大图预览 / 备份
   ============================================================ */

/* 恋爱纪念日（在一起的第一天，恋爱日历从这天开始） */
window.LOVE_START = '2026-12-18';

/* ---------- 顶部导航 ---------- */
/* base: 当前页面到站点根目录的相对前缀，如 '../' 或 '../../' */
function renderNav(active, base){
  base = base || '';
  const items = [
    {key:'travel',   name:'旅行足迹', href: base + 'travel/index.html'},
    {key:'calendar', name:'恋爱日历', href: base + 'calendar/index.html'},
    {key:'mailbox',  name:'信箱',     href: base + 'mailbox/index.html'},
    {key:'memo',     name:'备忘录',   href: base + 'memo/index.html'},
  ];
  const days = daysTogether();
  return `<header class="site-nav">
    <a class="logo" href="${base}index.html"><b>🦌<i>❤️</i>🐶</b></a>
    <div class="links">
      ${items.map(i => `<a href="${i.href}" class="${i.key===active?'active':''}">${i.name}</a>`).join('')}
    </div>
    <div class="nav-right">
      <span class="who">${authorBadge('deer')}${authorBadge('dog')}</span>
      <span class="days">在一起 <b>${days}</b> 天</span>
    </div>
  </header>`;
}

function daysTogether(){
  const start = new Date(window.LOVE_START + 'T00:00:00');
  const today = new Date(); today.setHours(0,0,0,0);
  return Math.max(0, Math.round((today - start) / 86400000) + 1);
}

/* ---------- IndexedDB 存储（每个模块一个独立库） ---------- */
function createStore(dbName, storeName){
  let db = null;
  let fallback = [];
  storeName = storeName || 'records';

  function openDB(){
    return new Promise((resolve, reject)=>{
      if(!('indexedDB' in window)) return reject(new Error('no indexedDB'));
      const req = indexedDB.open(dbName, 1);
      req.onupgradeneeded = e => {
        const d = e.target.result;
        if(!d.objectStoreNames.contains(storeName)) d.createObjectStore(storeName, {keyPath:'id'});
      };
      req.onsuccess = e => resolve(e.target.result);
      req.onerror = () => reject(req.error);
    });
  }
  function tx(mode){ return db.transaction(storeName, mode).objectStore(storeName); }

  return {
    async init(){
      try{ db = await openDB(); }
      catch(e){ db = null; console.warn('IndexedDB 不可用，降级为内存存储'); }
    },
    all(){
      if(!db) return Promise.resolve(fallback.slice());
      return new Promise((res, rej)=>{
        const out = [];
        const req = tx('readonly').openCursor();
        req.onsuccess = e => { const c = e.target.result; if(c){ out.push(c.value); c.continue(); } else res(out); };
        req.onerror = () => rej(req.error);
      });
    },
    put(rec){
      if(!db){ const i = fallback.findIndex(r=>r.id===rec.id); i>=0 ? fallback[i]=rec : fallback.push(rec); return Promise.resolve(); }
      return new Promise((res, rej)=>{
        const req = tx('readwrite').put(rec);
        req.onsuccess = () => res(); req.onerror = () => rej(req.error);
      });
    },
    remove(id){
      if(!db){ fallback = fallback.filter(r=>r.id!==id); return Promise.resolve(); }
      return new Promise((res, rej)=>{
        const req = tx('readwrite').delete(id);
        req.onsuccess = () => res(); req.onerror = () => rej(req.error);
      });
    }
  };
}

/* ---------- 工具 ---------- */
function uid(prefix){
  return (prefix||'r') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2,7);
}
function escapeHtml(s){
  return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function todayStr(){
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

let _toastTimer;
function toast(msg){
  let el = document.getElementById('toast');
  if(!el){
    el = document.createElement('div'); el.id = 'toast'; el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg; el.classList.add('show');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(()=> el.classList.remove('show'), 2200);
}

function ensureLightbox(){
  let lb = document.getElementById('lightbox');
  if(!lb){
    lb = document.createElement('div'); lb.id = 'lightbox'; lb.className = 'lightbox';
    lb.innerHTML = '<img id="lightboxImg" alt="">';
    document.body.appendChild(lb);
    lb.addEventListener('click', ()=> lb.classList.remove('open'));
    document.addEventListener('keydown', e => { if(e.key === 'Escape') lb.classList.remove('open'); });
  }
  return lb;
}
function openLightbox(src){
  const lb = ensureLightbox();
  document.getElementById('lightboxImg').src = src;
  lb.classList.add('open');
}

/* 照片压缩为 JPEG dataURL */
function compressImage(file, maxDim, quality){
  maxDim = maxDim || 1400; quality = quality || 0.82;
  return new Promise((resolve, reject)=>{
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let w = img.width, h = img.height;
        const scale = Math.min(1, maxDim / Math.max(w,h));
        w = Math.round(w*scale); h = Math.round(h*scale);
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0,0,w,h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/* 批量读取图片文件 */
async function readImageFiles(fileList){
  const arr = [...fileList].filter(f => f.type.startsWith('image/'));
  const out = [];
  for(const f of arr){
    try{ out.push(await compressImage(f)); }catch(e){ /* 跳过损坏文件 */ }
  }
  return out;
}

/* ---------- 备份导入导出 ---------- */
function exportBackup(records, filename){
  const blob = new Blob([JSON.stringify({version:1, exportedAt:new Date().toISOString(), records})], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href), 1000);
  toast('备份文件已导出');
}

async function importBackup(file, store, existing, normalize){
  const data = JSON.parse(await file.text());
  const incoming = Array.isArray(data) ? data : (data.records || []);
  if(!Array.isArray(incoming)) throw new Error('格式不正确');
  const ids = new Set(existing.map(r=>r.id));
  const added = [];
  for(const r of incoming){
    const rec = normalize(r);
    if(!rec) continue;
    if(ids.has(rec.id)) continue;
    await store.put(rec);
    added.push(rec);
  }
  return added;
}

/* 随站点发布的初始数据（records.json），仅在本地为空时导入一次 */
async function loadSeedRecords(flagKey, store, normalize){
  if(localStorage.getItem(flagKey)) return [];
  try{
    const resp = await fetch('records.json', {cache:'no-cache'});
    if(!resp.ok) return [];
    const data = await resp.json();
    const incoming = Array.isArray(data) ? data : (data.records || []);
    if(!Array.isArray(incoming) || !incoming.length) return [];
    const added = [];
    for(const r of incoming){
      const rec = normalize(r);
      if(!rec) continue;
      await store.put(rec);
      added.push(rec);
    }
    localStorage.setItem(flagKey, '1');
    return added;
  }catch(e){ return []; }
}

/* ---------- 添加人：露宝 / 狗狗 ---------- */
window.AUTHORS = {
  deer: {key:'deer', name:'露宝', emoji:'🦌'},
  dog:  {key:'dog',  name:'狗狗', emoji:'🐶'},
};
function defaultAuthor(){
  const a = localStorage.getItem('puppy-last-author');
  return AUTHORS[a] ? a : 'deer';
}
function rememberAuthor(a){ if(AUTHORS[a]) localStorage.setItem('puppy-last-author', a); }
function authorPickerHTML(sel){
  sel = AUTHORS[sel] ? sel : defaultAuthor();
  return '<div class="author-pick">' + Object.values(AUTHORS).map(a =>
    '<button type="button" class="ap ' + a.key + (sel === a.key ? ' on' : '') + '" data-author="' + a.key + '">'
    + a.emoji + ' ' + a.name + '</button>').join('') + '</div>';
}
function authorBadge(a){
  const x = AUTHORS[a]; if(!x) return '';
  return '<span class="author-badge ' + x.key + '">' + x.emoji + ' ' + x.name + '</span>';
}
function authorClass(a){ return AUTHORS[a] ? ' by-' + a : ''; }
