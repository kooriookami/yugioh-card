import guide from '../README.md?atlas-guide';
import integration from '../INTEGRATION.md?atlas-guide';
import validation from '../VALIDATION.md?atlas-guide';
import measurements from '../data/README.md?atlas-guide';
import { sharedIconReader } from '../kit/compose.mjs';
import { runtimePath } from '../kit/integration.mjs';
import { Loupe } from './loupe.js';
import { createStudio } from './studio.js';

export function startOffline(manifest, sources) {
  startAtlas(manifest, sharedIconReader(manifest, path => sources[path]));
}

export function startAtlas(m, load) {
  const $ = key => document.getElementById(key);
  const rows = m.assets.concat(m.additional).sort((a, b) => a.id - b.id);
  const rushFooter = rows
    .filter(r => r.family === 'Rush Duel' && ['wordmark', 'copyright-jp-white'].includes(r.key))
    .map(r => ({ id:r.id, role:r.name, x:r.new[0], y:r.new[1] }));
  const targets = new Map(rows.map(r => [r.id, runtimePath(r.path)]));
  const byId = new Map(rows.map(r => [r.id, r]));
  const id = n => byId.get(Number(n));
  const num = n => String(n).padStart(3,'0');
  const escape = value => String(value).replace(/[&<>"']/g, x => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[x]);
  const sub = r => !r.original && r.path.startsWith('assets/') ? (r.fieldCenterPSD ? 'classic' : 'extras') : r.path.split('/')[0];
  const searchMap=new Map(rows.map(r=>[r.id,[
    num(r.id),r.name,r.category,r.localCategory,r.key,r.path,r.family,
    r.art,...r.texts,...r.faces,r.inner?.word,r.glyphRD?'FOT-キアロ Std B.ttf':'',
  ].join(' ').toLowerCase()]));
  const save = (data,name,type='image/svg+xml') => {
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([data],{ type:type+';charset=utf-8' }));
    a.download=name;
    document.body.append(a);
    a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),12000);
  };
  function tile(r,inside=false) {
    const tone = inside ? bg(r) : '';
    return '<span aria-hidden="true" class="tile ' + tone + '"><img loading="lazy" decoding="async" src="' + escape(r.path) + '" alt=""></span>';
  }
  function bg(r) {
    if (/-(white|on)$/.test(r.key)||r.category==='印记与徽标'||r.category==='属性球'||r.category==='等级与阶级'||r.category==='防伪贴') return 'dark';
    if (r.path.includes('/letters/')||r.path.includes('/labels/')||r.path.includes('/levels/')||r.path.includes('/faces/')||r.path.includes('/stars/')) return 'dark';
    if (r.category==='卡背'||r.category==='出血'||r.category==='卡框底纸'||r.category==='整框') return 'midtone';
    if (r.category==='插画框'||r.category==='连接箭头') return 'deep';
    return 'light';
  }
  let toastTimer;
  const tip = txt => {
    clearTimeout(toastTimer);
    $('toast').textContent=txt;
    $('toast').hidden=false;
    toastTimer=setTimeout(()=>$('toast').hidden=true,3500);
  };
  const scopes={ all:'全部',assets:'有原图记录',frames:'透明框',layers:'分层部件',extras:'补充素材',classic:'中心卡扩展' };
  let scope='all',page=1,filtered=rows;
  let size=30;
  const drawScope=()=>{
    $('scope').innerHTML=Object.entries(scopes).map(([key,name])=>{
      const n=key==='all'?rows.length:rows.filter(v=>sub(v)===key).length;
      return `<button type="button" data-scope="${key}" class="${key===scope?'active':''}" aria-pressed="${key===scope}">${name}<span>${n}</span></button>`;
    }).join('');
  };
  function results(reset=true){
    if(reset) page=1;
    const q=$('query').value.trim().toLowerCase();
    const tokens=q.split(/\s+/);
    const number=q.match(/^(?:(?:#|№|no\.?)\s*)?(\d+)$/)?.[1];
    // 有效编号优先，其余数字仍可匹配钢印等素材的字样。
    const asset=byId.get(Number(number));
    const f=$('family').value,c=$('category').value;
    const usage = $('usage').value;
    filtered=rows.filter(r=>{
      if (usage && Boolean(targets.get(r.id)) !== (usage === 'runtime')) return false;
      if(scope!=='all' && sub(r)!==scope) return false;
      if((f&&r.family!==f)||(c&&r.category!==c)) return false;
      return asset ? r===asset : tokens.every(token=>searchMap.get(r.id).includes(token));
    });
    size = filtered.length > 30 && filtered.length <= 32 ? 32 : 30;
    const n=Math.ceil(filtered.length/size);
    page=Math.min(Math.max(1,n),page);
    $('count').textContent=filtered.length+' 件'+(n>1?'　'+page+' / '+n:'');
    $('shelf').innerHTML=filtered.slice((page-1)*size,page*size).map(r=>`<button class="card" data-id="${r.id}" title="${escape(r.path)}">
      <span class="thumb ${bg(r)}">${tile(r)}<span class="tag">${num(r.id)}</span></span>
      <span class="copy"><strong>${escape(r.name)}</strong><span class="meta"><span>${r.family}</span><span>${r.new[2]} × ${r.new[3]}</span></span></span>
    </button>`).join('')||'<div class="empty">没有匹配的素材<br><button class="plain" id="clearAll">清除全部条件</button></div>';
    if ($('clearAll')) $('clearAll').onclick=resetGallery;
    const btn=(k,label,off=false)=>`<button data-page="${k}" ${off?'disabled':''} class="${page===k?'active':''}">${label}</button>`;
    const control=[];
    if (n>1) {
      control.push(btn(page-1,'上一页',page===1));
      let last=0;
      for (let j=1;j<=n;j++) if (j===1||j===n||Math.abs(j-page)<=1) {
        if (last&&last!==j-1) control.push('<span>…</span>');
        control.push(btn(j,j));last=j;
      }
      control.push(btn(page+1,'下一页',page===n));
    }
    $('pages').innerHTML=control.join('');
    drawScope();
  }
  function resetGallery(){
    ['query','family','category','usage'].forEach(k=>$(k).value='');
    scope='all';
    results();
  }
  for (const [key,label] of [['family','全部系列'],['category','全部分类']]) {
    $(key).innerHTML='<option value="">'+label+'</option>'+[...new Set(rows.map(r=>r[key]))].map(a=>'<option>'+a+'</option>').join('');
  }
  for (let k of ['family','category','usage']) $(k).onchange=()=>results();
  $('query').oninput=()=>results();
  $('query').onkeydown=e=>{if(e.key==='Enter'&&filtered.length)open(filtered[0].id);};
  $('clear').onclick=resetGallery;
  $('scope').onclick=e=>{
    const btn=e.target.closest('button');
    if (!btn) return;
    scope=btn.dataset.scope;
    for (let k of ['query','family','category','usage']) $(k).value='';
    results();
  };
  $('shelf').onclick=e=>{
    const button=e.target.closest('[data-id]');
    if (button) open(Number(button.dataset.id));
  };
  $('pages').onclick=e=>{
    if (e.target.dataset.page) {
      page=Number(e.target.dataset.page);
      results(false);
      $('scope').scrollIntoView({ block:'start' });
    }
  };
  const modal=$('detail');
  const glass=new Loupe($('inspect'));
  const nice=t=>t===null?'—':String(Math.round(t*1000)/1000);
  const signed=x=>x>0?'+'+nice(x):nice(x);
  const fmt=r=>r.map(nice).join(', ');
  function table(r) {
    const line=(tag,data,chg=false)=>'<tr><td>'+tag+'</td>'+data.map(x=>'<td class="'+(chg&&x?'changed':'')+'" title="'+(x??'')+'">'+(chg?signed(x):nice(x))+'</td>').join('')+'</tr>';
    return '<table><thead><tr><th>单位 px</th><th>x</th><th>y</th><th>宽</th><th>高</th></tr></thead><tbody>'+
      (r.old?line('原图',r.old):'')+line('当前',r.new)+(r.delta?line('差值',r.delta,true):'')+'</tbody></table>';
  }
  const label=v=>{
    if (v.slot) return ({ 'level':'等级（含灵摆）','level13':'13 星',rank:'阶级（含灵摆）',rank13:'13 阶',series2:'第 2 期等级',series2full:'第 2 期 12 星' })[v.series]+' · 第 '+v.slot+' 颗';
    if (v.lang) return ({ jp:'日文',sc:'简中',tc:'繁中',en:'英文',kr:'韩文',astral:'星光体' })[v.lang]+' · '+(v.layout==='shared'?'魔法与陷阱':v.layout==='spell'?'魔法':'陷阱');
    return v.variant;
  };
  let active,activePos,sequence=[],depth=[],serial=0,oldTask=0,oldSrc;
  let compareWanted=false;
  const originals=new Map();
  function originalUrl(r) {
    const file=originals.get(r.original);
    return file ? URL.createObjectURL(file) : null;
  }
  function clearBefore() {
    oldTask++;
    glass.setOriginal(null);
    if (oldSrc?.startsWith('blob:')) URL.revokeObjectURL(oldSrc);
    oldSrc=null;
  }
  // 在素材的本地坐标系中比较。整卡位移只在明确选择落版检查时应用。
  function registration(r, p, mode) {
    const [ox, oy, ow, oh] = p.old;
    const [nx, ny, w, h] = p.new;
    if (mode === 'layout') return [(ox ?? 0) - (nx ?? 0), (oy ?? 0) - (ny ?? 0), ow, oh];
    const centered = [(w - ow) / 2, (h - oh) / 2, ow, oh];
    if (mode === 'native') return centered;
    const a = r.oldBox, b = r.newBox;
    if (!a || !b || !a[2] || !a[3]) return centered;
    // 属性球的透明扩边为伸出的笔画留空间，主球仍沿画布中心对齐。
    if (r.category === '属性球') return centered;
    // 矩形尺寸相同且边缘差不超过一个像素时，保留像素网格原点。
    const offset = [0, 1].map(i => b[i] + b[i + 2] / 2 - a[i] - a[i + 2] / 2);
    const same = ow === w && oh === h;
    if (same && offset.every(n => Math.abs(n) <= 1)) return [0, 0, w, h];
    // 阴影的透明余量不参与缩放，比较不同尺寸的同类图标时保持原比例。
    const longest = item => Math.max(item[2], item[3]);
    const scale = same || Math.abs(longest(a) - longest(b)) <= 2 ? 1 : longest(b) / longest(a);
    const at = i => b[i] + b[i + 2] / 2 - (a[i] + a[i + 2] / 2) * scale;
    return [at(0), at(1), ow * scale, oh * scale];
  }
  function alignOriginal(img) {
    const mode = $('alignMode').value;
    const bounds = registration(active, activePos, mode);
    glass.setOriginal(img, bounds);
    const k = bounds[2] / activePos.old[2];
    const state = mode === 'layout' ? '保留整卡位置差' : mode === 'native' ? '按原尺寸居中' :
      (Math.abs(k - 1) > .0001 ? '原图等比缩放至 ' + +(k * 100).toFixed(1) + '%' : '忽略整卡位移');
    $('comparisonInfo').textContent = '左侧为原图 · ' + state;
  }
  $('alignMode').onchange = () => { if (glass.old) alignOriginal(glass.old); };
  async function compareNow() {
    clearBefore();
    const r=active;
    const info=$('comparisonInfo');
    const ticket=oldTask;
    if (!r?.original) return;
    $('alignMode').hidden = !$('compare').checked;
    if (!$('compare').checked) {info.textContent='选择本地原图后可拖动分界线对照';return;}
    info.textContent='读取本机原图…';
    const url=originalUrl(r);
    try{
      if (!url) throw new Error('no original');
      const img=new Image();
      img.alt='项目原图';
      oldSrc=url;
      img.src=url;
      await img.decode();
      if (ticket!==oldTask||!modal.open) return;
      alignOriginal(img);
    }catch{
      if (ticket!==oldTask) return;
      info.textContent='请选择包含该原图的本地素材目录';
      $('compare').checked=false;
      $('alignMode').hidden=true;
      compareWanted=false;
    }
  }
  $('compare').onchange=()=>{compareWanted=$('compare').checked;compareNow();};
  $('originals').onchange=e=>{
    originals.clear();
    for(const f of e.target.files){
      const key=f.webkitRelativePath.split('/').slice(-3).join('/');
      if (m.assets.some(r=>r.original===key)) originals.set(key,f);
    }
    if (!originals.size) {
      $('comparisonInfo').textContent='未识别到项目原图，请选择父目录';
      return;
    }
    compareWanted=$('compare').checked=true;compareNow();
  };
  document.querySelector('label[for=originals]').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('originals').click();}};
  function describe(r,at) {
    const options=m.variants.filter(t=>t.id===r.id);
    const kit=m.components[r.id];
    const detail=$('assetDetails');
    const prev=depth.length?'<button id="backOne" class="text-link">← 返回组合图</button>':'';
    const footer=r.path.startsWith('frames/rush/');
    const parts=footer?rushFooter:(kit?.layers||[]);
    const links=parts.map(t=>`<button class="comp-link" data-part="${t.id}">${tile(id(t.id),true)}<strong>${t.role}</strong><small>${num(t.id)}　(${t.x}, ${t.y})</small></button>`).join('');
    const letters=r.state==='PSD 形状'&&r.texts.length?'<section class="glyph-info"><h3>矢量形状 <small>'+escape(r.fit)+'</small></h3><p class="letter-content">'+escape(r.texts.join(' ｜ '))+'</p></section>':r.faces.length?`<section class="glyph-info"><h3>字体轮廓 <small>${escape(r.fit)}</small></h3>
       <p class="letter-content">${escape(r.texts.join(' ｜ '))}</p>
       <p class="note">${escape(r.faces.join('　/　'))}</p></section>`:'';
    const download=escape(r.path);
    const target = targets.get(r.id);
    const usage = target
      ? '<section><h3>资源接入 <small>运行时</small></h3><div class="mono">' + escape(target) + '</div></section>'
      : '<section><h3>资源接入 <small>仅供参考</small></h3></section>';
    detail.innerHTML=`<div class="group"><span>${r.family}　/　${r.localCategory||r.category}</span></div>
      <div class="mono">${download}</div>${prev}
      <div class="row"><a class="btn primary" href="${download}" download>下载 SVG</a><a class="btn plain" href="${download}" target="_blank">打开原大 ↗</a></div>
      ${usage}
      <section><h3>整卡坐标 <small>左上角为原点</small></h3>
      ${options.length?'<select aria-label="选择放置条件" id="placement">'+options.map(t=>'<option value="'+t.variant+'" '+(r.variant===t.variant?'selected':'')+'>'+label(t)+'</option>').join('')+'</select>':''}
      <div id="xy"></div>
      </section>
      ${links?'<section><h3>'+(footer?'底部标志 <small>字标随框，版权行可选</small>':'分层部件 <small>编号与局部坐标</small>')+'</h3>'+links+'</section>':''}
      ${letters}`;
    const fileLink=detail.querySelector('a[download]');
    fileLink.onclick=async e=>{
      if (e.ctrlKey || e.shiftKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      try {
        save(await load(r.path),r.path.split('/').pop());
      } catch {
        window.open(r.path,'_blank','noopener');
      }
    };
    detail.querySelectorAll('[data-part]').forEach(b=>b.onclick=()=>{
      depth.push([r.id,sequence]);
      showAsset(Number(b.dataset.part),parts.map(l=>l.id));
    });
    if ($('backOne')) $('backOne').onclick=()=>showAsset(...depth.pop());
    function setPosition(change) {
      const p=options.find(t=>t.variant===$('placement')?.value)||r;
      activePos=p;
      $('xy').innerHTML=table(p)+(p.centers?'<p class="note">中心 ('+fmt(p.centers)+')</p>':'')+
        (p.new[0]===null?'<p class="note">独立图片，没有父级位置。</p>':'');
      if(change && glass.old) alignOriginal(glass.old);
    }
    if (at && $('placement')) {
      const exact=options.find(t=>t.new[0]===at.x&&t.new[1]===at.y&&(!at.key||t.variant===at.key));
      if(exact)$('placement').value=exact.variant;
    }
    setPosition(false);
    if ($('placement')) $('placement').onchange=()=>setPosition(true);
  }
  function open(n,order=null,at=null) {
    depth=[];
    showAsset(Number(n),order||filtered.map(v=>v.id),at);
  }
  async function showAsset(n,order,at=null) {
    const r=id(n);
    if (!r) return;
    const ticket=++serial;
    clearBefore();
    sequence=order;
    active=r;
    if (!modal.open) modal.showModal();
    $('serial').textContent='№ '+num(n)+'　/　'+scopes[sub(r)];
    $('name').textContent=r.name;
    $('prev').disabled=$('next').disabled=order.length<2;
    $('compareBar').hidden=!r.original;
    $('compare').checked=compareWanted&&!!r.original;
    describe(r,at);
    $('assetDetails').scrollTop=0;
    modal.querySelector('.detail-core').scrollTop=0;
    glass.setTone(bg(r)==='dark'?'dark':bg(r)==='deep'?'warm':'grid');
    try {
      const raw=await load(r.path);
      if (ticket!==serial||!modal.open) return;
      glass.set(raw,r.new[2],r.new[3],r.viewBox);
      glass.landmarks(r, m.components[r.id]?.layers, id);
      compareNow();
    }catch (e) { glass.error(e.message); }
  }
  const step = k => {
    if (!sequence.length) return;
    const i=sequence.indexOf(active.id);
    showAsset(sequence[(i+k+sequence.length)%sequence.length],sequence);
  };
  $('prev').onclick=()=>step(-1);
  $('next').onclick=()=>step(1);
  $('close').onclick=()=>modal.close();
  modal.onclose=()=>{if(modal.open)return; ++serial;clearBefore();glass.dispose();active=null;};
  modal.addEventListener('click', e=>{
    if(e.target!==modal)return;
    const box=modal.getBoundingClientRect();
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)modal.close();
  });
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)||e.altKey||e.ctrlKey||e.metaKey)return;
    if(modal.open){
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
        e.preventDefault();step(e.key==='ArrowRight'?1:-1);
      }else glass.key(e);
    } else if(e.key==='/'&&!$('gallery').hidden){
      e.preventDefault();$('query').focus();
    }
  });
  const manuals = { guide, integration, measurements, validation };
  const fileIds = new Map(rows.map(row => [row.path, row.id]));
  function readManual(key) {
    const article = $('manual');
    article.innerHTML = manuals[key];
    for (const a of article.querySelectorAll('a[href]')) {
      const href = a.getAttribute('href');
      const asset = fileIds.get(href) || Number(href.match(/^#asset-(\d+)$/)?.[1]);
      if (asset) {
        a.href = '#asset-' + asset;
        a.onclick = e => {
          if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          open(asset, rows.map(r => r.id));
        };
      } else if (!href.startsWith('#')) {
        a.target = '_blank';
        a.rel = 'noopener';
      }
    }
  }
  const navigate = () => {
    const hash=location.hash.slice(1);
    const custom=/^studio-kr(?:-(?:dark|earth|divine|fire|light|spell|trap|water|wind))?$/.test(hash)?hash.slice(7):hash==='studio-tcg'?'tcg':hash==='studio-fc'?'fc':hash==='studio-fc-back'?'fc-back':'';
    const page = Object.hasOwn(manuals, hash) ? 'manual' : custom || hash === 'studio' ? 'studio' : 'gallery';
    if (page === 'manual') readManual(hash);
    const tab = page === 'manual' ? (hash === 'measurements' ? 'guide' : hash) : page;
    if (modal.open && !(/^asset-\d+$/.test(hash) && id(hash.slice(6)))) modal.close();
    for(let node of document.querySelectorAll('main>section'))node.hidden=node.id!==page;
    document.querySelectorAll('.head [data-page]').forEach(a=>{
      a.classList.toggle('active',a.dataset.page===tab);
      if(a.dataset.page===tab)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
    });
    if(page==='studio')studio.start(custom);
    if(hash==='attributes'||hash==='rush-attributes'||hash==='field-center'){
      scope='all';
      $('query').value='';
      $('usage').value='';
      $('family').value=hash==='rush-attributes'?'Rush Duel':hash==='field-center'?'场地中心卡':'';
      $('category').value=hash==='field-center'?'':'属性球';
      results();
    }else if(hash==='gallery') resetGallery();
    if(/^asset-\d+$/.test(hash)&&id(hash.slice(6)))open(Number(hash.slice(6)),rows.map(r=>r.id));
    window.scrollTo(0,0);
  };
  const studio = createStudio({ $, m, load, save, id, open, tip, num });
  const runtime = rows.filter(row => targets.get(row.id)).length;
  $('usage').options[1].textContent += ' · ' + runtime;
  $('usage').options[2].textContent += ' · ' + (rows.length - runtime);
  results();
  document.querySelectorAll('.head a[href^="#"]').forEach(a=>a.addEventListener('click',e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    e.preventDefault();
    if (location.hash !== a.hash) history.pushState(null,'',a.hash);
    navigate();
  }));
  window.addEventListener('hashchange',navigate);
  navigate();
}
