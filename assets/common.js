/* ============================================================
   🦌❤️🐶 · 站点公共脚本
   导航渲染 / IndexedDB 存储 / 照片压缩 / 提示条 / 大图预览 / 备份
   ============================================================ */

/* 恋爱纪念日（在一起的第一天，恋爱日历从这天开始） */
window.LOVE_START = '2026-12-18';
/* 认识的第一天 / 两个人的生日（月-日） */
window.MET_DAY = '2026-10-02';
window.BIRTHDAYS = { deer: '02-18', dog: '08-23' };   // 露宝 2.18，狗狗 8.23

/* ---------- 顶部导航 ---------- */
/* base: 当前页面到站点根目录的相对前缀，如 '../' 或 '../../' */
function renderNav(active, base){
  base = base || '';
  const items = [
    {key:'travel',   name:'旅行足迹', ico:'🧳', short:'旅行', href: base + 'travel/index.html'},
    {key:'calendar', name:'恋爱日历', ico:'<span class="cal-icon mini"><b>12月</b><i>18</i></span>', short:'日历', href: base + 'calendar/index.html'},
    {key:'mailbox',  name:'信箱',     ico:'💌', short:'信箱', href: base + 'mailbox/index.html'},
    {key:'memo',     name:'备忘录',   ico:'📝', short:'备忘', href: base + 'memo/index.html'},
  ];
  const days = daysTogether();
  return `<header class="site-nav">
    <a class="logo" href="${base}index.html"><b>🦌<i>❤️</i>🐶</b></a>
    <div class="links">
      ${items.map(i => `<a href="${i.href}" class="${i.key===active?'active':''}"><i class="ti">${i.ico}</i><span class="tl">${i.name}</span><span class="ts">${i.short}</span></a>`).join('')}
    </div>
    <div class="nav-right">
      <span class="who">${authorBadge('deer')}${authorBadge('dog')}</span>
      ${Sync.buttonHTML()}
      <span class="days">在一起 <b>${days}</b> 天</span>
    </div>
  </header>`;
}

function daysTogether(){
  const start = new Date(window.LOVE_START + 'T00:00:00');
  const today = new Date(); today.setHours(0,0,0,0);
  return Math.max(0, Math.round((today - start) / 86400000) + 1);
}

/* 从某天起算第几天（当天算第 1 天） */
function daysSince(dateStr){
  const start = new Date(dateStr + 'T00:00:00');
  const today = new Date(); today.setHours(0,0,0,0);
  return Math.max(0, Math.round((today - start) / 86400000) + 1);
}
/* 距离下一个生日还有几天（今天就是生日返回 0） */
function nextBirthday(mmdd){
  const today = new Date(); today.setHours(0,0,0,0);
  const [m, d] = mmdd.split('-').map(Number);
  let next = new Date(today.getFullYear(), m - 1, d);
  if(next < today) next = new Date(today.getFullYear() + 1, m - 1, d);
  return { days: Math.round((next - today) / 86400000), date: next, label: m + '月' + d + '日' };
}
/* 某天是不是谁的生日：返回 'deer' / 'dog' / '' */
function birthdayOf(dateStr){
  const md = dateStr.slice(5);
  for(const k in window.BIRTHDAYS) if(window.BIRTHDAYS[k] === md) return k;
  return '';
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
    get(id){
      if(!db) return Promise.resolve(fallback.find(r=>r.id===id) || null);
      return new Promise((res, rej)=>{
        const req = tx('readonly').get(id);
        req.onsuccess = () => res(req.result || null); req.onerror = () => rej(req.error);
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

/* ---------- 照片：选择 / 拍照 / 压缩 ---------- */
const IMG_EXT = /\.(jpe?g|png|gif|webp|heic|heif|bmp|avif)$/i;
/* 有些手机相册返回的照片没有类型，按文件名再判断一次 */
function isImageFile(f){
  if(!f) return false;
  if(f.type && f.type.indexOf('image/') === 0) return true;
  return (!f.type || f.type === 'application/octet-stream') && IMG_EXT.test(f.name || '');
}
function isHeic(f){ return /heic|heif/i.test(f.type || '') || /\.(heic|heif)$/i.test(f.name || ''); }

/* 先用 createImageBitmap（省内存、会按拍摄方向自动转正），不行再退回 <img> */
async function decodeImage(file){
  if(window.createImageBitmap){
    try{ return await createImageBitmap(file, {imageOrientation: 'from-image'}); }catch(e){}
    try{ return await createImageBitmap(file); }catch(e){}
  }
  const url = URL.createObjectURL(file);
  try{
    return await new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error('decode'));
      img.src = url;
    });
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

/* 照片压缩为 JPEG dataURL（最长边 1400） */
async function compressImage(file, maxDim, quality){
  maxDim = maxDim || 1400; quality = quality || 0.82;
  const img = await decodeImage(file);
  let w = img.width || img.naturalWidth, h = img.height || img.naturalHeight;
  if(!w || !h) throw new Error('decode');
  const scale = Math.min(1, maxDim / Math.max(w, h));
  w = Math.max(1, Math.round(w * scale)); h = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  if(img.close) img.close();
  const out = canvas.toDataURL('image/jpeg', quality);
  canvas.width = canvas.height = 0;
  return out;
}

/* 批量读取图片：会提示处理进度和失败原因，不再悄悄丢图 */
async function readImageFiles(fileList){
  const all = [...(fileList || [])];
  const arr = all.filter(isImageFile);
  const skipped = all.length - arr.length;
  const out = []; let heicFail = 0, otherFail = 0;
  if(arr.length > 1) toast('正在处理 ' + arr.length + ' 张照片…');
  for(const f of arr){
    try{ out.push(await compressImage(f)); }
    catch(e){ if(isHeic(f)) heicFail++; else otherFail++; }
  }
  const msgs = [];
  if(heicFail) msgs.push(heicFail + ' 张 HEIC 格式照片无法读取（可在相机设置里把照片格式改成「兼容性最佳 / JPG」）');
  if(otherFail) msgs.push(otherFail + ' 张照片读取失败');
  if(skipped) msgs.push(skipped + ' 个文件不是图片');
  if(msgs.length) toast(msgs.join('；'));
  else if(out.length) toast('已添加 ' + out.length + ' 张照片');
  return out;
}

/* 照片选择区：「相册」和「拍照」都用 label 直接触发，手机 App 里也能打开 */
function photoPickerHTML(dzId){
  return '<div class="pick-row">'
    + '<label class="dropzone" id="' + dzId + '" for="fFiles">🖼 从相册选择<span class="pk-sub">可多选，电脑上也能把图片拖进来</span></label>'
    + '<label class="cam-btn" for="fCam">📷<span>拍照</span></label>'
    + '</div>'
    + '<input type="file" id="fFiles" class="file-hide" accept="image/*" multiple>'
    + '<input type="file" id="fCam" class="file-hide" accept="image/*" capture="environment">';
}
/* 绑定相册 / 拍照 / 拖拽，选完后清空输入框（同一张照片可以再选一次） */
function bindPhotoPicker(dzId, onFiles){
  ['fFiles', 'fCam'].forEach(id => {
    const el = document.getElementById(id);
    if(el) el.onchange = () => { const fl = [...el.files]; el.value = ''; if(fl.length) onFiles(fl); };
  });
  const dz = document.getElementById(dzId);
  if(!dz) return;
  dz.ondragover = e => { e.preventDefault(); dz.classList.add('drag'); };
  dz.ondragleave = () => dz.classList.remove('drag');
  dz.ondrop = e => { e.preventDefault(); dz.classList.remove('drag'); const fl = [...e.dataTransfer.files]; if(fl.length) onFiles(fl); };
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

/* ============================================================
   GitHub 同步：每次保存自动提交到私有仓库
   - 文字：data/<模块>.json      照片：data/photos/<哈希>.jpg
   - 页面从仓库直接读取最新数据，不依赖重新部署
   ============================================================ */
var Sync = (function(){
  var CFG_KEY = 'puppy-sync-config';
  var LABEL = {world:'世界地图', china:'中国地图', calendar:'恋爱日历', mailbox:'信箱', memo:'备忘录'};
  var MIME = {jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', webp:'image/webp', gif:'image/gif'};
  var status = 'off', lastError = '', lastOk = 0, busy = 0, lastPull = 0, roundErr = null;
  var stores = [], photoCache = null;

  function cfg(){
    try{
      var c = JSON.parse(localStorage.getItem(CFG_KEY));
      if(c && c.owner && c.repo && c.token){
        return {owner:c.owner, repo:c.repo, token:cleanToken(c.token), branch:c.branch || 'main',
                api:(c.api || 'https://api.github.com').replace(/\/+$/, '')};
      }
    }catch(e){}
    return null;
  }
  function setCfg(c){ if(c) localStorage.setItem(CFG_KEY, JSON.stringify(c)); else localStorage.removeItem(CFG_KEY); }
  function enabled(){ return !!cfg(); }

  /* ---------- 编码工具 ---------- */
  function b64encodeUtf8(str){
    var bytes = new TextEncoder().encode(str), bin = '', CH = 0x8000;
    for(var i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return btoa(bin);
  }
  function b64decodeUtf8(b64){
    var bin = atob(String(b64).replace(/\s/g, '')), bytes = new Uint8Array(bin.length);
    for(var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function strHash(str){
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for(var i = 0; i < str.length; i++){
      var ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0') + str.length.toString(36);
  }
  function blobToDataURL(blob){
    return new Promise(function(res, rej){ var r = new FileReader(); r.onload = function(){ res(r.result); }; r.onerror = rej; r.readAsDataURL(blob); });
  }
  function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }

  /* ---------- GitHub API ---------- */
  function explain(code, msg){
    if(code === 401) return '令牌无效或已过期，请在同步设置里重新填写';
    if(code === 403) return /rate limit/i.test(msg) ? 'GitHub 请求太频繁，请稍后再试' : '令牌没有写入权限（需要 Contents：Read and write）';
    if(code === 409) return '同时有人在保存，正在重试';
    return 'GitHub 返回 ' + code + (msg ? '：' + msg : '');
  }
  function contentsPath(p){ return '/contents/' + p.split('/').map(encodeURIComponent).join('/'); }
  async function gh(path, opt){
    opt = opt || {};
    var c = cfg(); if(!c) throw new Error('还没有设置同步');
    var headers = {'Authorization': 'Bearer ' + c.token,
                   'Accept': opt.raw ? 'application/vnd.github.raw' : 'application/vnd.github+json'};
    if(opt.body) headers['Content-Type'] = 'application/json';
    var res;
    try{
      res = await fetch(c.api + '/repos/' + encodeURIComponent(c.owner) + '/' + encodeURIComponent(c.repo) + path,
        {method: opt.method || 'GET', cache: 'no-store', headers: headers, body: opt.body ? JSON.stringify(opt.body) : undefined});
    }catch(e){
      var ne = new Error(navigator.onLine === false ? '网络已断开，恢复后会自动同步' : '连不上 GitHub，请检查网络');
      ne.network = true; throw ne;
    }
    if(res.status === 404) return null;
    if(!res.ok){
      var msg = ''; try{ msg = (await res.json()).message || ''; }catch(e){}
      var err = new Error(explain(res.status, msg)); err.status = res.status; err.raw = msg; throw err;
    }
    return opt.raw ? res.blob() : res.json();
  }
  async function getDoc(module){
    var c = cfg(), p = 'data/' + module + '.json', ref = '?ref=' + encodeURIComponent(c.branch);
    var meta = await gh(contentsPath(p) + ref);
    if(!meta) return {doc: null, sha: null};
    var text;
    if(meta.content && meta.encoding === 'base64') text = b64decodeUtf8(meta.content);
    else text = await (await gh(contentsPath(p) + ref, {raw: true})).text();
    var doc;
    try{ doc = JSON.parse(text); }catch(e){ throw new Error('仓库里的 ' + p + ' 不是有效的 JSON，可能被手动改坏了'); }
    if(!doc || typeof doc !== 'object') doc = {};
    if(!Array.isArray(doc.records)) doc.records = [];
    return {doc: doc, sha: meta.sha};
  }
  function putFile(p, b64, sha, message){
    var c = cfg(), body = {message: message, content: b64, branch: c.branch};
    if(sha) body.sha = sha;
    return gh(contentsPath(p), {method: 'PUT', body: body});
  }

  /* ---------- 照片：仓库里单独存文件，本机缓存 ---------- */
  async function photos(){
    if(!photoCache){ photoCache = createStore('puppy-photo-cache', 'photos'); await photoCache.init(); }
    return photoCache;
  }
  async function toRemoteRec(rec){
    var pc = await photos(), out = [], list = Array.isArray(rec.photos) ? rec.photos : [];
    for(var i = 0; i < list.length; i++){
      var p = list[i];
      if(typeof p !== 'string') continue;
      if(p.indexOf('data:') !== 0){ out.push(p); continue; }
      var m = p.match(/^data:(image\/[a-z0-9.+-]+);base64,(.*)$/i);
      if(!m) continue;
      var ext = /png/i.test(m[1]) ? 'png' : /webp/i.test(m[1]) ? 'webp' : /gif/i.test(m[1]) ? 'gif' : 'jpg';
      var path = 'data/photos/' + strHash(p) + '.' + ext;
      if(!(await pc.get(path))){
        try{ await putFile(path, m[2], null, '上传照片'); }
        catch(e){ if(!(e.status === 422 && /sha/i.test(e.raw || ''))) throw e; }
        await pc.put({id: path, data: p});
      }
      out.push(path);
    }
    return Object.assign({}, rec, {photos: out, _u: Date.now()});
  }
  async function fromRemoteRec(rr){
    var pc = await photos(), c = cfg(), out = [], list = Array.isArray(rr.photos) ? rr.photos : [];
    for(var i = 0; i < list.length; i++){
      var p = list[i];
      if(typeof p !== 'string') continue;
      if(p.indexOf('data:') === 0){ out.push(p); continue; }
      var hit = await pc.get(p);
      if(!hit){
        try{
          var blob = await gh(contentsPath(p) + '?ref=' + encodeURIComponent(c.branch), {raw: true});
          if(!blob) continue;
          var ext = (p.split('.').pop() || 'jpg').toLowerCase();
          hit = {id: p, data: await blobToDataURL(new Blob([blob], {type: MIME[ext] || 'image/jpeg'}))};
          await pc.put(hit);
        }catch(e){ if(e.network) throw e; console.warn('[同步] 照片下载失败', p, e); continue; }
      }
      out.push(hit.data);
    }
    return Object.assign({}, rr, {photos: out});
  }

  /* ---------- 写入 json（冲突自动重试合并） ---------- */
  function recTitle(r){ return r.title || (r.text ? String(r.text).replace(/\s+/g, ' ').slice(0, 20) : '') || r.date || ''; }
  function commitMessage(module, ops){
    var label = LABEL[module] || module;
    if(ops.length === 1){
      var o = ops[0];
      if(o.t === 'del') return '[' + label + '] 删除一条记录';
      var a = window.AUTHORS && AUTHORS[o.rec.author || o.rec.owner];
      return '[' + label + '] ' + (a ? a.name + ' ' : '') + '保存「' + recTitle(o.rec) + '」';
    }
    return '[' + label + '] 同步 ' + ops.length + ' 条改动';
  }
  async function commitOps(module, ops){
    var path = 'data/' + module + '.json';
    for(var attempt = 0; attempt < 6; attempt++){
      var got = await getDoc(module);
      var doc = got.doc || {records: []};
      ops.forEach(function(o){
        if(o.t === 'put'){
          var idx = doc.records.findIndex(function(r){ return r && r.id === o.rec.id; });
          if(idx >= 0) doc.records[idx] = o.rec; else doc.records.push(o.rec);
        } else {
          doc.records = doc.records.filter(function(r){ return r && r.id !== o.id; });
        }
      });
      var out = {version: 1, module: module, updatedAt: new Date().toISOString(), records: doc.records};
      try{
        await putFile(path, b64encodeUtf8(JSON.stringify(out, null, 2)), got.sha, commitMessage(module, ops));
        return out;
      }catch(e){
        var conflict = e.status === 409 || (e.status === 422 && /sha/i.test(e.raw || ''));
        if(!conflict) throw e;
        await sleep(250 + Math.random() * 600 * (attempt + 1));
      }
    }
    throw new Error('同时保存的人太多，稍后会自动再试');
  }

  /* ---------- 状态显示 ---------- */
  function pendingCount(){
    var n = 0;
    for(var i = 0; i < localStorage.length; i++){
      var k = localStorage.key(i);
      if(k && k.indexOf('puppy-sync-q-') === 0){ try{ n += (JSON.parse(localStorage.getItem(k)) || []).length; }catch(e){} }
    }
    return n;
  }
  function statusText(){
    if(!enabled()) return {cls: 'off', txt: '未开启同步'};
    if(status === 'syncing' || (status === 'off' && stores.length)) return {cls: 'syncing', txt: '同步中…'};
    if(status === 'error') return {cls: 'error', txt: '同步失败'};
    if(lastOk){
      var d = new Date(lastOk);
      return {cls: 'ok', txt: '已同步 ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')};
    }
    return {cls: 'ok', txt: '已开启同步'};
  }
  function buttonHTML(){
    var s = statusText();
    return '<button class="sync-btn ' + s.cls + '" id="syncBtn" title="同步设置"><i></i><span>' + s.txt + '</span></button>';
  }
  function infoHTML(){
    var c = cfg(), s = statusText(), n = pendingCount();
    if(!c) return '<span class="si off">当前未开启：记录只保存在这台设备的浏览器里。</span>';
    return '<span class="si ' + s.cls + '">' + s.txt + '</span> · 仓库 <b>' + escapeHtml(c.owner + '/' + c.repo) + '</b>（' + escapeHtml(c.branch) + '）'
      + (n ? ' · 还有 <b>' + n + '</b> 条待上传' : '')
      + (lastError ? '<div class="se">' + escapeHtml(lastError) + '</div>' : '');
  }
  function paint(){
    var b = document.getElementById('syncBtn');
    if(b){
      var s = statusText();
      b.className = 'sync-btn ' + s.cls;
      b.title = lastError || '同步设置';
      b.querySelector('span').textContent = s.txt;
    }
    var info = document.getElementById('syncInfo'); if(info) info.innerHTML = infoHTML();
  }
  function begin(){ if(busy === 0) roundErr = null; busy++; status = 'syncing'; paint(); }
  function end(err){
    busy = Math.max(0, busy - 1);
    if(err){
      console.warn('[同步]', err);
      if(!roundErr) toast('同步失败：' + err.message);
      roundErr = err;
    }
    if(busy === 0){
      if(roundErr){ status = 'error'; lastError = roundErr.message; }
      else { status = 'ok'; lastOk = Date.now(); lastError = ''; }
    }
    paint();
  }

  /* ---------- 设置面板 ---------- */
  /* 从输入里提取真正的令牌：去掉空格、引号、零宽字符，以及误被自动填充进去的其它内容 */
  function cleanToken(raw){
    var t = String(raw || '').replace(/[\u200B-\u200D\uFEFF\u00A0]/g, '').replace(/\s+/g, '');
    var m = t.match(/github_pat_[A-Za-z0-9_]{20,}/) || t.match(/gh[pousr]_[A-Za-z0-9]{30,}/);
    if(m) return m[0];
    return t.replace(/^(bearer|token)[:=]?/i, '').replace(/^["'“”‘’]+|["'“”‘’]+$/g, '');
  }
  function tokenHint(t){
    if(!t) return '没有填写令牌';
    var kind = /^github_pat_/.test(t) ? 'Fine-grained 令牌' : /^ghp_/.test(t) ? '经典令牌' : '格式不像 GitHub 令牌';
    var show = t.length > 16 ? t.slice(0, 15) + '…' + t.slice(-4) : t;
    var warn = (/^github_pat_/.test(t) && t.length !== 93) ? '（正常应为 93 位，可能没复制完整）'
             : (/^ghp_/.test(t) && t.length !== 40) ? '（正常应为 40 位，可能没复制完整）'
             : (!/^(github_pat_|gh[pousr]_)/.test(t)) ? '（GitHub 令牌应以 github_pat_ 开头）' : '';
    return '收到的令牌：' + show + '，共 ' + t.length + ' 位，' + kind + warn;
  }
  function val(id){ var x = document.getElementById(id); return x ? x.value.trim() : ''; }
  function field(id, label, v, ph){
    return '<div class="field"><label for="' + id + '">' + label + '</label><input type="text" id="' + id + '" value="'
      + escapeHtml(v || '') + '" placeholder="' + ph + '" autocomplete="off" spellcheck="false"></div>';
  }
  function closePanel(){ var m = document.getElementById('syncModal'); if(m) m.remove(); }
  function openPanel(){
    closePanel();
    var c = cfg() || {}, on = enabled();
    var el = document.createElement('div');
    el.className = 'sync-modal'; el.id = 'syncModal';
    el.innerHTML = '<div class="sync-sheet">'
      + '<div class="sh-head"><b>☁️ 同步到 GitHub 仓库</b><button class="sh-x" id="syncClose" title="关闭">×</button></div>'
      + '<div class="sh-body">'
      + '<p class="sh-desc">开启后，每次保存都会自动写进私有仓库的 <code>data/</code> 文件夹（文字在 json 里，照片在 <code>data/photos/</code>）。露宝和狗狗在各自设备上打开，都能看到最新内容。<br>这些设置只保存在这台设备的浏览器里。</p>'
      + '<div class="sh-info" id="syncInfo">' + infoHTML() + '</div>'
      + '<div class="sh-grid">'
      + field('sOwner', 'GitHub 用户名', c.owner, '例如：silucao')
      + field('sRepo', '仓库名', c.repo, '例如：puppy-love')
      + field('sBranch', '分支', c.branch || 'main', 'main')
      + '<div class="field sh-full"><label for="sToken">访问令牌（Fine-grained token）</label><div class="sh-tok">'
      + '<input type="text" class="tok-mask" id="sToken" name="gh-access-token" value="' + escapeHtml(c.token || '') + '" placeholder="github_pat_…" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true">'
      + '<button type="button" class="btn sm" id="sEye">显示</button></div></div>'
      + '<details class="sh-adv"' + (c.api && c.api !== 'https://api.github.com' ? ' open' : '') + '><summary>高级设置</summary>'
      + field('sApi', 'API 地址（一般不用改）', c.api || 'https://api.github.com', 'https://api.github.com') + '</details>'
      + '</div>'
      + '<div class="sh-acts">'
      + (on ? '<button class="btn danger" id="sOff">关闭同步</button><button class="btn" id="sLink">复制设置链接给对方</button><button class="btn" id="sNow">立即同步</button>' : '')
      + '<button class="btn primary" id="sSave">' + (on ? '保存设置' : '连接并开启同步') + '</button>'
      + '</div>'
      + '<div class="sh-link" id="sLinkBox" hidden><p>把下面的链接发给对方，在 TA 的设备上打开一次就完成设置。链接里含有令牌，只发给对方本人：</p><textarea readonly id="sLinkText"></textarea></div>'
      + '</div></div>';
    document.body.appendChild(el);
    el.addEventListener('click', function(e){ if(e.target === el) closePanel(); });
    document.getElementById('syncClose').onclick = closePanel;
    document.getElementById('sEye').onclick = function(){
      var t = document.getElementById('sToken');
      t.classList.toggle('tok-mask');
      this.textContent = t.classList.contains('tok-mask') ? '显示' : '隐藏';
    };
    document.getElementById('sSave').onclick = saveFromPanel;
    if(on){
      document.getElementById('sNow').onclick = function(){ pullAll(true); };
      document.getElementById('sLink').onclick = copyLink;
      document.getElementById('sOff').onclick = function(){
        if(!confirm('关闭后这台设备不再自动上传，仓库里已有的数据不受影响。确定关闭吗？')) return;
        setCfg(null); clearQueues(); toast('已关闭同步');
        setTimeout(function(){ location.reload(); }, 600);
      };
    }
  }
  async function saveFromPanel(){
    var btn = document.getElementById('sSave');
    var c = {owner: val('sOwner').replace(/^@/, ''), repo: val('sRepo'), branch: val('sBranch') || 'main', token: cleanToken(val('sToken')), api: val('sApi') || 'https://api.github.com'};
    var tokInput = document.getElementById('sToken'); if(tokInput) tokInput.value = c.token;
    var m = (c.repo + ' ' + c.owner).match(/github\.com\/([^\/\s]+)\/([^\/\s#?]+)/i);
    if(m){ c.owner = m[1]; c.repo = m[2].replace(/\.git$/, ''); }
    if(!c.owner || !c.repo || !c.token){ toast('用户名、仓库名和令牌都要填'); return; }
    btn.disabled = true; btn.textContent = '正在连接…';
    var old = localStorage.getItem(CFG_KEY);
    setCfg(c);
    try{
      var repo = await gh('');
      if(!repo) throw new Error('找不到仓库 ' + c.owner + '/' + c.repo + '，或令牌没有这个仓库的权限');
      if(repo.permissions && repo.permissions.push === false) throw new Error('这个账号对仓库没有写入权限');
      toast(repo.private === false ? '已连接（注意：这个仓库是公开的）' : '已连接，开始同步');
      setTimeout(function(){ location.reload(); }, 700);
    }catch(e){
      if(old) localStorage.setItem(CFG_KEY, old); else localStorage.removeItem(CFG_KEY);
      btn.disabled = false; btn.textContent = enabled() ? '保存设置' : '连接并开启同步';
      var detail = e.status === 401
        ? 'GitHub 不认这个令牌。' + tokenHint(c.token) + '。请回 GitHub 令牌页确认它没有被删除或过期；不确定的话，重新生成一个，点复制按钮后直接粘贴进来。'
        : e.message;
      toast(e.status === 401 ? 'GitHub 不认这个令牌，看下方说明' : e.message);
      var info = document.getElementById('syncInfo');
      if(info) info.innerHTML = '<div class="se">' + escapeHtml(detail) + '</div>';
    }
  }
  function setupLink(){
    var c = cfg(); if(!c) return '';
    var payload = {owner: c.owner, repo: c.repo, branch: c.branch, token: c.token};
    if(c.api !== 'https://api.github.com') payload.api = c.api;
    var enc = b64encodeUtf8(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return location.href.split('#')[0] + '#sync=' + enc;
  }
  function copyLink(){
    var link = setupLink(), box = document.getElementById('sLinkBox'), ta = document.getElementById('sLinkText');
    box.hidden = false; ta.value = link; ta.focus(); ta.select();
    var ok = function(){ toast('设置链接已复制'); };
    var fallback = function(){ try{ if(document.execCommand('copy')) ok(); }catch(e){} };
    if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(ok, fallback);
    else fallback();
  }
  function readHash(){
    var m = location.hash.match(/[#&]sync=([A-Za-z0-9_-]+)/);
    if(!m) return;
    try{
      var s = m[1].replace(/-/g, '+').replace(/_/g, '/');
      while(s.length % 4) s += '=';
      var c = JSON.parse(b64decodeUtf8(s));
      if(c && c.owner && c.repo && c.token){ setCfg(c); sessionStorage.setItem('puppy-sync-welcome', '1'); }
    }catch(e){ console.warn('设置链接无效', e); }
    history.replaceState(null, '', location.pathname + location.search);
  }
  function clearQueues(){
    var ks = [];
    for(var i = 0; i < localStorage.length; i++){ var k = localStorage.key(i); if(k && k.indexOf('puppy-sync-q-') === 0) ks.push(k); }
    ks.forEach(function(k){ localStorage.removeItem(k); });
  }
  function pullAll(force){
    if(!enabled()) return;
    if(!force && Date.now() - lastPull < 5000) return;
    lastPull = Date.now();
    stores.forEach(function(s){ s.pull(); });
  }

  readHash();
  document.addEventListener('click', function(e){ if(e.target.closest && e.target.closest('#syncBtn')) openPanel(); });
  document.addEventListener('keydown', function(e){ if(e.key === 'Escape') closePanel(); });
  document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'visible') pullAll(false); });
  window.addEventListener('online', function(){ pullAll(true); });
  window.addEventListener('beforeunload', function(e){ if(busy > 0){ e.preventDefault(); e.returnValue = ''; } });
  function welcome(){
    if(sessionStorage.getItem('puppy-sync-welcome')){
      sessionStorage.removeItem('puppy-sync-welcome');
      setTimeout(function(){ toast('同步设置完成 🎉 正在读取仓库里的记录'); }, 300);
    }
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', welcome); else welcome();

  return {
    cfg: cfg, enabled: enabled, begin: begin, end: end, buttonHTML: buttonHTML, openPanel: openPanel,
    getDoc: getDoc, commitOps: commitOps, toRemoteRec: toRemoteRec, fromRemoteRec: fromRemoteRec,
    register: function(s){ stores.push(s); }, touch: function(){ lastPull = Date.now(); }
  };
})();

/* 把本地存储包一层：本地照常读写，同时排队上传到仓库 */
function createSyncedStore(module, base){
  var qKey = 'puppy-sync-q-' + module, listeners = [], chain = Promise.resolve();
  function getQ(){ try{ return JSON.parse(localStorage.getItem(qKey)) || []; }catch(e){ return []; } }
  function setQ(q){ if(q.length) localStorage.setItem(qKey, JSON.stringify(q)); else localStorage.removeItem(qKey); }
  function enqueue(t, id){
    if(!Sync.enabled()) return;
    var q = getQ().filter(function(o){ return o.id !== id; });
    q.push({t: t, id: id, n: Date.now() + Math.random()});
    setQ(q);
    run(false);
  }
  function run(doPull){
    var go = function(){ return cycle(doPull); };
    chain = chain.then(go, go);
    return chain;
  }
  function same(a, b){
    if(!a || !b) return false;
    if(a._u !== undefined || b._u !== undefined) return a._u === b._u;
    return JSON.stringify(Object.assign({}, a, {photos: (a.photos || []).length})) ===
           JSON.stringify(Object.assign({}, b, {photos: (b.photos || []).length}));
  }
  async function applyRemote(doc){
    var pend = {}; getQ().forEach(function(o){ pend[o.id] = 1; });
    var local = await base.all(), lm = {}, rids = {}, changed = 0;
    local.forEach(function(r){ lm[r.id] = r; });
    var recs = doc.records || [];
    for(var i = 0; i < recs.length; i++){
      var rr = recs[i];
      if(!rr || !rr.id) continue;
      rids[rr.id] = 1;
      if(pend[rr.id] || same(lm[rr.id], rr)) continue;
      await base.put(await Sync.fromRemoteRec(rr)); changed++;
    }
    for(var j = 0; j < local.length; j++){
      if(!rids[local[j].id] && !pend[local[j].id]){ await base.remove(local[j].id); changed++; }
    }
    if(changed){
      var all = await base.all();
      listeners.forEach(function(f){ try{ f(all); }catch(e){ console.warn(e); } });
    }
  }
  async function cycle(doPull){
    var c = Sync.cfg();
    if(!c) return;
    var joinKey = 'puppy-sync-joined-' + module + '@' + c.owner + '/' + c.repo + '#' + c.branch;
    var q = getQ();
    if(!localStorage.getItem(joinKey)){
      var ids = {}; q.forEach(function(o){ ids[o.id] = 1; });
      (await base.all()).forEach(function(r){ if(!ids[r.id]) q.push({t: 'put', id: r.id, n: 0}); });
      setQ(q); doPull = true;
    }
    if(!q.length && !doPull) return;
    Sync.begin();
    try{
      var ops = [];
      if(q.length){
        var map = {}; (await base.all()).forEach(function(r){ map[r.id] = r; });
        for(var i = 0; i < q.length; i++){
          var o = q[i];
          if(o.t === 'put'){ if(map[o.id]) ops.push({t: 'put', rec: await Sync.toRemoteRec(map[o.id])}); }
          else ops.push({t: 'del', id: o.id});
        }
      }
      var doc = ops.length ? await Sync.commitOps(module, ops) : ((await Sync.getDoc(module)).doc || {records: []});
      if(q.length){
        var done = {}; q.forEach(function(o){ done[o.id + '|' + o.n] = 1; });
        setQ(getQ().filter(function(o){ return !done[o.id + '|' + o.n]; }));
      }
      localStorage.setItem(joinKey, '1');
      await applyRemote(doc);
      Sync.end(null);
    }catch(e){ Sync.end(e); }
  }
  var api = {
    module: module,
    init: function(){ return base.init(); },
    all: function(){ return base.all(); },
    put: async function(rec){ await base.put(rec); enqueue('put', rec.id); },
    remove: async function(id){ await base.remove(id); enqueue('del', id); },
    onRemote: function(fn){ listeners.push(fn); },
    pull: function(){ Sync.touch(); return run(true); }
  };
  Sync.register(api);
  return api;
}

/* ============================================================
   手机 App：离线缓存 + 安装到桌面
   ============================================================ */
var PWA = (function(){
  var script = document.currentScript;
  var root = script && script.src ? new URL('../', script.src) : null;
  var deferred = window.__bip || null, listeners = [];
  var standalone = function(){
    return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  };
  if(standalone()) document.documentElement.classList.add('is-app');

  if(root && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')){
    window.addEventListener('load', function(){
      navigator.serviceWorker.register(new URL('sw.js', root).href, {scope: root.href}).catch(function(e){ console.warn('[App] 离线缓存未启用', e); });
    });
  }
  window.addEventListener('beforeinstallprompt', function(e){
    e.preventDefault(); deferred = e; window.__bip = e;
    listeners.forEach(function(f){ f(true); });
  });
  window.addEventListener('appinstalled', function(){
    deferred = null;
    listeners.forEach(function(f){ f(false); });
    toast('已安装到桌面 🎉 以后点图标就能打开');
  });
  return {
    standalone: standalone,
    canInstall: function(){ return !!deferred; },
    onChange: function(f){ listeners.push(f); },
    install: async function(){
      if(!deferred) return false;
      deferred.prompt();
      var r = await deferred.userChoice;
      deferred = null; window.__bip = null;
      listeners.forEach(function(f){ f(false); });
      return r && r.outcome === 'accepted';
    }
  };
})();