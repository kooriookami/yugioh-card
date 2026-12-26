const limit = (n, low, high) => Math.min(high, Math.max(low, n));
const blobUrl = raw => URL.createObjectURL(new Blob([raw], { type: 'image/svg+xml;charset=utf-8' }));
const tones = { grid: '透明格', dark: '深底', warm: '纸色', white: '白底' };
export class Loupe {
  constructor(element) {
    this.root = element;
    this.scale = 1;
    this.dx = this.dy = 0;
    this.wipe = 50;
    this.fitMode = true;
    this.serial = 0;
    this.tone = 'grid';
    this.queue = 0;
    this.gesture = new Map();
    this.root.innerHTML = `<div class="controls">
      <div class="scale-buttons">
        <button data-scale="fit" title="适合窗口（F）">适合</button>
        <button data-scale="one" class="hundred" title="原始尺寸（1）">原大</button>
        <button data-scale="minus" class="step" aria-label="缩小">−</button>
        <output class="zoom-label"></output>
        <button data-scale="plus" class="step" aria-label="放大">+</button>
      </div><div class="tones" aria-label="底色">${Object.keys(tones).map(k =>
        '<button data-tone="' + k + '" class="' + k + '-bg" aria-label="' + tones[k] + '" title="' + tones[k] + '"></button>').join('')}</div></div>
      <div class="stage" tabindex="0" aria-label="缩放检查画面">
        <img class="under" alt="" hidden>
        <div class="plane original"></div><div class="plane current"></div>
        <span hidden class="edge-label old-label">原图</span><span hidden class="edge-label new-label">SVG</span>
        <div class="divider" role="slider" aria-label="原图显示比例" aria-valuemin="0" aria-valuemax="100" tabindex="0" hidden></div>
        <div hidden class="alert"></div>
      </div>
      <div class="spots" hidden></div>
      <div class="stage-note">滚轮或双指缩放 · 拖动画面平移 · 双击切换原大</div>`;
    this.$ = sel => this.root.querySelector(sel);
    this.stage = this.$('.stage');
    this.overlay = this.$('.current');
    this.was = this.$('.original');
    this.divider = this.$('.divider');
    this.under = this.$('.under');
    this.root.querySelectorAll('[data-scale]').forEach(el => el.onclick = () => this.action(el.dataset.scale));
    this.root.querySelectorAll('[data-tone]').forEach(el => el.onclick = () => this.setTone(el.dataset.tone));
    this.stage.addEventListener('wheel', e => {
      if (!this.raw) return;
      e.preventDefault();
      const z = limit(e.deltaY * (e.deltaMode ? 13 : 1), -160, 160);
      const rect = this.stage.getBoundingClientRect();
      this.zoom(this.scale * Math.exp(-z * (e.ctrlKey ? .012 : .0026)), e.clientX - rect.left, e.clientY - rect.top);
    }, { passive: false });
    this.stage.onpointerdown = e => this.start(e);
    this.stage.onpointermove = e => this.move(e);
    this.stage.onlostpointercapture = e => this.stop(e);
    this.stage.onpointerup = this.stage.onpointercancel = e => this.stop(e);
    this.stage.ondblclick = e => {
      if (e.target !== this.divider) this.action(!this.fitMode && this.scale === 1 ? 'fit' : 'one');
    };
    this.stage.onkeydown = e => {
      if (e.target === this.divider) {
        if (!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
        e.preventDefault();
        e.stopPropagation();
        this.split(e.key === 'Home' ? 0 : e.key === 'End' ? 100 : this.wipe + (e.key === 'ArrowLeft' ? -3 : 3));
      } else this.key(e);
    };
    this.observer = new ResizeObserver(() => {
      if (!this.raw || !this.stage.clientWidth) return;
      if (this.fitMode) this.fit();
      else this.update(0);
    });
    this.observer.observe(this.stage);
    this.setTone('grid');
  }
  key(e) {
    const code = ({ 'f':'fit', 'F':'fit', '1':'one', '=':'plus', '+':'plus', '-':'minus','0':'fit' })[e.key];
    if (!code || e.ctrlKey || e.altKey || e.metaKey) return;
    e.preventDefault();
    e.stopPropagation();
    this.action(code);
  }
  setTone(t) {
    this.tone = t;
    this.stage.className = 'stage ' + t + '-bg';
    this.root.querySelectorAll('[data-tone]').forEach(el => {
      el.classList.toggle('on', el.dataset.tone === t);
      el.setAttribute('aria-pressed', String(el.dataset.tone === t));
    });
  }
  set(raw, w, h, view = [0,0,w,h], preserve = false) {
    const reset = !preserve || this.w !== w || this.h !== h || !this.raw;
    this.serial++;
    this.raw = raw;
    this.w = w;
    this.h = h;
    this.view = view;
    this.error('');
    this.setOriginal(null);
    if (reset) {
      this.overlay.replaceChildren();
      this.live = null;
      this.fit();
    } else this.update(0);
  }
  landmarks(record, layers = [], getEntry) {
    const holder=this.$('.spots');
    holder.replaceChildren();
    holder.hidden=true;
    if (!record) return;
    const logo = record.inner?.word === 'TM';
    if (!logo && (this.w < 1100 || this.h < 900)) return;
    const g=record.group;
    const family=record.family;
    const [left,top]=record.new||[0,0];
    const missing=record.category==='插画框';
    const full=record.path?.startsWith('layers/');
    if (full) return;
    const back=g==='back'||(record.category==='卡背'&&family!=='场地中心卡');
    const fc=g==='field-center'||family==='场地中心卡';
    const s2=g==='series2'||family==='第 2 期';
    const rush=g==='rush'||family==='Rush Duel';
    const pend=g==='pendulum'||record.key?.includes('pendulum');
    const ill=pend?[96,353]:s2?[174,444]:rush?[1290,272]:[148,351];
    const anchors=logo?[]:back?[['厂标',239,117],['旋纹',325,556],['光带',1090,1245],['商标',1080,1843]]:
      fc&&(record.frame==='back'||['card-back','card-back-20th','crest','crest-20th','medallion','frame-edge'].includes(record.key))?[['外缘',93,120],['魔法阵',744,595],['标志',744,1050],['旋纹',735,1285]]:
      fc&&(record.category==='底纸'||record.key==='inscription')?[['上方',744,250],['中心',744,1040],['下方',744,1800]]:
      fc?[['左侧字',93,1040],['右侧字',1395,1040],['区域',744,1521],['铭牌',744,1780]]:
      missing&&!pend?[['左上',...ill],['右上',1394-ill[0],ill[1]],['左下',ill[0],s2?1591:1451],['右下',1394-ill[0],s2?1591:1451]]:
      [['纸边',67,77],['标题',1223,s2?201:160],['插画角',...ill],
        pend?['刻度',144,1355]:['说明框',s2?127:90,s2?1676:rush?1470:1515],['卡底',1215,1903]];
    const marker = layers.find(layer => getEntry(layer.id).inner);
    if (logo || marker) {
      const { x, y } = logo ? { x: left, y: top } : marker;
      const { word, now: [l, t, w, h] } = logo ? record.inner : getEntry(marker.id).inner;
      const isTM = word === 'TM';
      anchors.unshift([isTM?'TM':'韩文上标',x+l+w/2,y+t+h/2,isTM?96:92]);
    }
    for(const [label,x,y,detail] of anchors){
      const b=document.createElement('button');
      b.textContent=label;
      b.onclick=()=>this.lookAt(x-(left||0),y-(top||0),detail);
      holder.append(b);
    }
    holder.hidden=false;
  }
  lookAt(x,y,detail) {
    this.fitMode=false;
    this.scale=detail?limit(Math.min(this.stage.clientWidth/detail,this.stage.clientHeight/(detail*.66)),1,20):limit(this.stage.clientWidth/355,1.3,3.75);
    this.dx=(this.w/2-x)*this.scale;
    this.dy=(this.h/2-y)*this.scale;
    this.update(0);
  }
  dispose() {
    this.serial++;
    clearTimeout(this.queue);
    this.raw = this.live = null;
    this.overlay.replaceChildren();
    this.setOriginal(null);
    this.illustration(null, null);
    this.gesture.clear();
  }
  error(message) {
    this.$('.alert').textContent = message;
    this.$('.alert').hidden = !message;
  }
  illustration(src, bounds) {
    this.under.hidden = !src;
    this.underBounds = bounds;
    if (src) {
      this.under.src = src;
      this.under.style.objectFit = 'cover';
      this.under.style.objectPosition = 'center top';
      this.sync();
    } else this.under.removeAttribute('src');
  }
  setOriginal(img, bounds) {
    this.old = img || null;
    this.oldBounds = bounds;
    this.was.replaceChildren();
    if (img) this.was.append(img);
    this.divider.hidden = this.$('.old-label').hidden = this.$('.new-label').hidden = !img;
    this.split(this.wipe);
    if (img) {
      if (this.fitMode) this.fit();
      else this.sync();
    }
  }
  split(p) {
    this.wipe = limit(p, 0, 100);
    const pct = this.wipe + '%';
    this.divider.style.left = 'clamp(14px,' + pct + ',100% - 14px)';
    this.divider.setAttribute('aria-valuenow', Math.round(this.wipe));
    this.overlay.style.clipPath = this.old ? 'inset(0 0 0 ' + pct + ')' : '';
    this.was.style.clipPath = this.old ? 'inset(0 ' + (100 - this.wipe) + '% 0 0)' : '';
  }
  fit() {
    if (!this.stage.clientWidth || !this.raw) return;
    const [x,y,w,h] = this.oldBounds || [0,0,this.w,this.h];
    const l = Math.min(0,x), t = Math.min(0,y);
    const r = Math.max(this.w,x+w), b = Math.max(this.h,y+h);
    const s = Math.min((this.stage.clientWidth-34)/(r-l),(this.stage.clientHeight-34)/(b-t),6);
    this.scale = Math.max(s,.01) * .96;
    this.dx = (this.w-l-r)*this.scale/2;
    this.dy = (this.h-t-b)*this.scale/2;
    this.fitMode = true;
    this.update(0);
  }
  action(cmd) {
    if (!this.raw) return;
    if (cmd === 'fit') return this.fit();
    if (cmd === 'one') {
      this.dx = this.dy = 0;
      this.zoom(1);
    } else this.zoom(this.scale*(cmd === 'plus' ? Math.SQRT2 : Math.SQRT1_2));
  }
  zoom(s, x = this.stage.clientWidth/2, y = this.stage.clientHeight/2) {
    if (!this.raw) return;
    const a = Math.min(.0625, .55 * this.stage.clientWidth / this.w, .55 * this.stage.clientHeight / this.h);
    const scale = limit(s, Math.max(a,.01), 32);
    const ratio = scale / this.scale;
    this.dx = this.dx * ratio + (x-this.stage.clientWidth/2)*(1-ratio);
    this.dy = this.dy * ratio + (y-this.stage.clientHeight/2)*(1-ratio);
    this.scale = scale;
    this.fitMode = false;
    this.update(70);
  }
  start(e) {
    if (e.button !== 0 || !this.raw) return;
    this.stage.setPointerCapture(e.pointerId);
    const split = e.target === this.divider && this.old;
    if (split) this.divider.focus({ preventScroll:true });
    this.gesture.set(e.pointerId,{ x:e.clientX, y:e.clientY, split });
  }
  stop(e) { this.gesture.delete(e.pointerId); }
  move(e) {
    const prev = this.gesture.get(e.pointerId);
    if (!prev) return;
    const x=e.clientX, y=e.clientY;
    const box=this.stage.getBoundingClientRect();
    if (prev.split) this.split((x-box.left)*100/box.width);
    else if (this.gesture.size > 1) {
      const b = [...this.gesture.values()].find(t => t !== prev);
      const last = Math.hypot(prev.x-b.x,prev.y-b.y);
      if (last > 5) this.zoom(this.scale*Math.hypot(x-b.x,y-b.y)/last,b.x-box.left,b.y-box.top);
    } else {
      this.fitMode=false;
      this.dx+=x-prev.x;
      this.dy+=y-prev.y;
      this.update(45);
    }
    prev.x=x;
    prev.y=y;
  }
  sync() {
    if (!this.raw) return;
    const s = this.scale;
    const x = this.stage.clientWidth/2 + this.dx - this.w*s/2;
    const y = this.stage.clientHeight/2 + this.dy - this.h*s/2;
    const place = (el, [l,t,w,h]) => Object.assign(el.style, {
      left: x+l*s+'px', top: y+t*s+'px', width: w*s+'px', height:h*s+'px',
    });
    if (this.old) place(this.old,this.oldBounds);
    if (this.live) place(this.live.img,this.live.bounds);
    if (this.underBounds) place(this.under,this.underBounds);
    this.origin = { x,y };
  }
  update(wait) {
    if (!this.raw || !this.stage.clientWidth) return;
    const sx = this.stage.clientWidth/2+this.w*this.scale/2-28;
    const sy = this.stage.clientHeight/2+this.h*this.scale/2-28;
    this.dx = limit(this.dx,-sx,sx);
    this.dy = limit(this.dy,-sy,sy);
    this.$('.zoom-label').textContent = Math.round(this.scale*100) + '%';
    this.$('[data-scale=fit]').classList.toggle('on',this.fitMode);
    this.$('[data-scale=one]').classList.toggle('on',!this.fitMode && this.scale===1);
    this.sync();
    clearTimeout(this.queue);
    const ticket = ++this.serial;
    this.queue = setTimeout(() => this.refresh(ticket), wait);
  }
  async refresh(ticket) {
    if (!this.raw || !this.stage.clientWidth || this.serial !== ticket) return;
    const { x, y } = this.origin;
    const s = this.scale;
    const [vx,vy,vw,vh] = this.view;
    const margin = 64;
    const l = Math.max(0,Math.floor((-x-margin)/s));
    const t = Math.max(0,Math.floor((-y-margin)/s));
    const w = Math.min(this.w,Math.ceil((this.stage.clientWidth-x+margin)/s))-l;
    const h = Math.min(this.h,Math.ceil((this.stage.clientHeight-y+margin)/s))-t;
    if (w<=0 || h<=0) return;
    const span = Math.max(w*s,h*s);
    const pixels = w*h*s*s;
    const sample = span <= 128 && pixels <= 4096 ? 16
      : span <= 320 && pixels <= 26000 ? 8
      : span <= 1080 && pixels <= 120000 ? 4
      : span <= 1800 && pixels <= 1700000 ? 2 : 1.45;
    const dpi = Math.min(Math.max(Math.min(devicePixelRatio,3), sample),2850/span);
    const aw = Math.max(1,Math.round(w*s*dpi)), ah = Math.max(1,Math.round(h*s*dpi));
    const view = [vx+l*vw/this.w,vy+t*vh/this.h,w*vw/this.w,h*vh/this.h];
    const patch = this.raw.replace(/^<svg[^>]*>/, tag => tag.replace(/\s+preserveAspectRatio="[^"]+"/,'').replace(/width="[^"]+"/,'width="'+aw+'"').replace(/height="[^"]+"/,'height="'+ah+'"').replace(/viewBox="[^"]+"/,'viewBox="'+view.join(' ')+'" preserveAspectRatio="none"'));
    const url=blobUrl(patch);
    const img=new Image();
    img.alt='';
    img.src=url;
    try {
      await img.decode();
      if (this.serial!==ticket) return;
      this.live={ img,bounds:[l,t,w,h] };
      this.overlay.replaceChildren(img);
      this.sync();
      this.root.dataset.paint=String(ticket);
      this.error('');
    } catch {
      if (this.serial===ticket) this.error('预览失败，请单独打开 SVG 查看');
    } finally { URL.revokeObjectURL(url); }
  }
}
