import { makePlan, compose, presets } from '../kit/compose.mjs';
import { Loupe } from './loupe.js';

export function createStudio({ $, m, load, save, id, open, tip, num }) {
  const labels={ normal:'通常',xyz:'超量',link:'连接',pendulum:'灵摆',spell:'魔法',trap:'陷阱',series2:'第 2 期',rush:'Rush Duel',back:'卡背','fc':'场地中心卡' };
  const names={ ...labels,effect:'效果',fusion:'融合',synchro:'同调',ritual:'仪式',token:'衍生物',standard:'正面','sky-dragon':'天空龙',tormentor:'巨神兵','winged-dragon':'翼神龙' };
  const families={ modern:'现代 OCG',pendulum:'灵摆',series2:'第 2 期',rush:'Rush Duel',back:'可组合卡背','field-center':'场地中心卡' };
  const atts={ earth:'地',water:'水',fire:'炎',wind:'风',light:'光',dark:'暗',divine:'神' };
  const languages={ sc:'简体中文',tc:'繁体中文',jp:'日文',kr:'韩文',en:'英文',de:'德文 · 暗',astral:'星光体' };
  const effects={ '':'无',continuous:'永续',equip:'装备',field:'场地','quick-play':'速攻',ritual:'仪式',counter:'反击' };
  const seals={ '0':'无',1:'样式 1',2:'样式 2',3:'样式 3',4:'样式 4' };
  const logos={ '':'无',ocg:'OCG',tcg:'TCG',rd:'Rush Duel' };
  const editions={ modern:'normal',pendulum:'pendulum',series2:'series2',rush:'rush',back:'back','field-center':'fc' };
  const copy={ '':'无',sc:'简中',jp:'日文',en:'英文' };
  const dir={ 1:'上',2:'右上',3:'右',4:'右下',5:'下',6:'左下',7:'左',8:'左上' };
  const stage=new Loupe($('model'));
  const special={
    ...Object.fromEntries(Object.keys(atts).map(att=>['kr-'+att,{ ...presets.normal,att,lang:'kr',copy:'' }])),
    'kr-spell':{ ...presets.spell,lang:'kr',copy:'' },
    'kr-trap':{ ...presets.trap,lang:'kr',symbol:'counter',copy:'' },
    kr:{ ...presets.trap,lang:'kr',symbol:'counter',copy:'' },
    'fc-back':{ ...presets.fc,frame:'back' },
    tcg:{ ...presets.back,logo:'tcg',frame:'tormentor' },
  };
  const current={ spec:null,name:'normal',art:null,url:null,plan:null,raw:null };
  let turn=0, artLoad=0;
  const cards=family=>m.additional.filter(t=>t.path.startsWith('frames/'+family+'/')).map(t=>t.key);
  const pick=(data,keys)=>Object.fromEntries(keys.map(k=>[k,data[k]]));
  const opts=(k,label,data,wide=false)=>`<label class="${wide?'wide':''}">${label}<select id="set-${k}" data-key="${k}">${Object.entries(data).map(([key,caption])=>'<option value="'+key+'" '+(String(current.spec[k]??'')===key?'selected':'')+'>'+caption+'</option>').join('')}</select></label>`;
  const check=(k,label,wide=false)=>`<label class="check ${wide?'wide':''}"><input type="checkbox" id="set-${k}" data-key="${k}" ${current.spec[k]?'checked':''}>${label}</label>`;
  const showArt=plan=>{
    const available=plan.family!=='back'&&plan.frame!=='back';
    $('artUi').hidden=!available;
    if (!available||!current.url) {
      stage.illustration(null,null);
      return;
    }
    const box=m.artwork.find(r=>r.name==='插画底图'&&r.layout===families[plan.family]);
    stage.illustration(current.url,box.new);
  };
  function controls(){
    const s=current.spec,f=s.family;
    const isFC=f==='field-center',rush=f==='rush',s2=f==='series2';
    const combat=!['spell','trap'].includes(s.frame);
    const pieces=[opts('family','系列',families,true)];
    const editorial=[];
    if (isFC){
      pieces.push(opts('frame','框型',{ standard:'正面',back:'背面' },true));
      const paper=m.standard.fieldCenterPSD.backgrounds;
      const colors=rows=>Object.fromEntries(rows.map(v=>[v.key,v.key==='silver'?'银灰拉丝':v.title]));
      if (s.frame==='standard'){
        pieces.push(opts('lang','语言',pick(languages,['sc','tc','jp','en'])),opts('background','背景',colors(paper)));
        editorial.push('金框和铭文取自经典卡 PSD。插画区透明，可在下方选图试排。');
      }else{
        pieces.push(opts('logo','卡背标志',{ normal:'普通版','20th':'20 周年版' },true),opts('background','外圈',colors(paper)),opts('center','中心',colors(paper.filter(v=>v.key!=='silver'))));
        editorial.push('外圈有 18 种底纹，中心有 17 种配色。魔法阵和金框沿用卡背 PSD 原始路径。');
      }
    }else if(f==='back'){
      pieces.push(opts('frame','底纸',pick(names,['normal','sky-dragon','tormentor','winged-dragon'])),opts('logo','商标',logos));
      pieces.push(check('konami','厂标'),check('registered','注册标记'));
      editorial.push('四种底纸可分别选择厂标、注册标记和底部商标。');
    }else{
      let keys=['sc','tc','jp','kr','en','astral'];
      if(rush) keys=['sc','jp'];
      if(s2) keys=['jp'];
      if(combat&&!rush&&!s2) keys.splice(keys.indexOf('astral'),0,'de');
      pieces.push(opts('frame','框型',pick(names,cards(f))),opts('lang','语言',pick(languages,keys)));
      if(combat){
        pieces.push(opts('att','属性',s.lang==='de'?{ dark:'暗' }:atts,s.frame==='link'));
        if(s.frame!=='link'){
          const max=s2?12:13;
          const counts=Object.fromEntries(Array.from({ length:max+1 },(_,j)=>[j,j||'无']));
          pieces.push(opts('count',s.frame==='xyz'?'阶级':'等级',counts));
          if(s.count===13&&s.frame!=='xyz') editorial.push(rush?'13 星数字为兼容示例。':'13 星由 13 阶的坐标反向推定。');
        }else{
          let h='<div class="arrow-group"><small>激活连接标记</small><div class="arrows">';
          for(let [d,uid]of [['↖',8],['↑',1],['↗',2],['←',7],['',0],['→',3],['↙',6],['↓',5],['↘',4]]){
            const on=s.arrows.includes(uid);
            h+=uid?`<button type="button" class="${on?'active':''}" data-dir="${uid}" aria-label="${dir[uid]}" aria-pressed="${on}">${d}</button>`:'<span>'+s.arrows.length+'</span>';
          }
          pieces.push(h+'</div></div>');
        }
        if(s.lang==='de')editorial.push('德文目前仅有暗属性字样，左右延伸的文字已保留。');
      }else{
        pieces.push(opts('symbol','魔陷图标',effects,true));
        if(s.symbol)editorial.push('图标按默认文字宽度定位。更换字体时需连同括号重新排版。');
        if(s2&&s.frame==='spell'&&s.symbol==='equip')pieces.push(check('early','早期附注排法',true));
      }
      if(!rush) pieces.push(opts('copy','版权行',s2?{ '':'无',jp:'日文' }:copy));
      if(s.copy&&!s2&&!rush)pieces.push(opts('copyColour','版权行颜色',{ '':'自动',black:'黑色',white:'白色' }));
      pieces.push(opts('seal','防伪贴',seals,rush));
      pieces.push(check('ball','属性球'));
      if (combat&&!s2)pieces.push(check('stats','攻守标识'));
      if(!s2&&!rush)pieces.push(check('anniversary','20 周年印记',true));
      if(rush){
        pieces.push(check('legend','LEGEND'));
        if(combat&&s.stats)pieces.push(check('maximum','极限攻击力'));
      }
      if(s2&&s.count===12&&combat)editorial.push('第 2 期 12 星单独居中，样本来自同一卡号。');
    }
    if(s.lang==='kr'&&s.ball&&['modern','pendulum'].includes(f))editorial.push('韩文采用等高版上标，字框取整数，字形无额外描边。');
    if (f === 'back' && s.logo) {
      const mark = m.assets.find(r => r.group === 'yugioh-back' && r.key === 'logo-' + s.logo)?.inner;
      if (mark) editorial.push('TM 在徽标内的字框为 ' + mark.now.slice(2).join(' × ') + ' px。');
    }
    $('settings').innerHTML=pieces.join('');
    $('planNote').textContent=editorial.join('')||'点击图层查看独立部件。卡名、说明和数值留给外部文字排版。';
    $('presets').querySelectorAll('button').forEach(btn=>{
      btn.classList.toggle('active',btn.dataset.preset===current.name);
      btn.setAttribute('aria-pressed',btn.dataset.preset===current.name);
    });
  }
  async function paint(preserve=true){
    const now=++turn;
    const spec=structuredClone(current.spec);
    $('saveSvg').disabled=$('saveJson').disabled=true;
    current.raw=null;
    try{
      const plan=makePlan(m,spec);
      const raw=await compose(plan, load);
      if (now!==turn)return;
      current.raw=raw;
      current.plan=plan;
      const heading=document.querySelector('#studio .title h1');
      heading.textContent=plan.family==='field-center'?'经典场地中心卡':'拼成透明卡框';
      document.querySelector('#studio .title p').textContent=plan.family!=='field-center'?'更换框型、语言和部件。插画仅在本机预览，导出的 SVG 保持插画开口透明。':
        plan.frame==='back'?'普通版与 20 周年版共用魔法阵。外圈和中心可分开选色。':'四语正面共用金框和区域。导出的 SVG 保留透明开口。';
      const title=plan.family==='back'&&plan.frame==='normal'?'标准':plan.family==='field-center'&&plan.frame==='back'?'背面':names[plan.frame];
      $('planTitle').textContent=families[plan.family]+' · '+title+(plan.family==='field-center'?' · '+(plan.frame==='back'?(current.spec.logo==='normal'?'普通版':'20 周年版'):languages[current.spec.lang]):'');
      $('planInfo').textContent=plan.w+' × '+plan.h+'　/　SVG';
      $('nLayers').textContent=plan.layers.length+' 层';
      $('stack').innerHTML=plan.layers.map((l,j)=>{
        const r=id(l.id);
        return `<button class="stack-row" data-ordinal="${j}" data-layer="${l.id}" title="${r.name}　${l.w} × ${l.h}"><span class="ids">${num(l.id)}</span><strong>${r.name}</strong><small>${l.x}, ${l.y}</small></button>`;
      }).join('');
      stage.set(raw,plan.w,plan.h,undefined,preserve);
      stage.landmarks({ group:plan.family,frame:plan.frame,family:families[plan.family] }, plan.layers, id);
      showArt(plan);
      $('saveSvg').disabled=$('saveJson').disabled=false;
    }catch(e){
      if(now!==turn)return;
      $('stack').innerHTML='';
      current.plan=null;
      stage.dispose();
      stage.error(e.message);
      tip(e.message);
    }
  }
  function preset(k,custom='') {
    current.name=k;
    current.custom=custom;
    current.spec=Object.assign({ ball:true,stats:true,count:0,seal:0,arrows:[],symbol:'',att:'light',lang:'jp',copy:'' },structuredClone(special[custom]||presets[k]));
    controls();paint(false);
  }
  $('settings').onchange=e=>{
    const k=e.target.dataset.key;
    if (!k)return;
    const s=current.spec;
    const val=e.target.type==='checkbox'?e.target.checked:['count','seal'].includes(k)?Number(e.target.value):e.target.value;
    if(k==='family')return preset(editions[val]);
    s[k]=val;
    if(k==='frame'){
      if(s.lang==='de'&&['spell','trap'].includes(val)) s.lang='jp';
      if(s.family==='series2'&&({ tormentor:1,'winged-dragon':1,'sky-dragon':1 })[val]){
        s.att='divine';s.count=10;
      }
      if(val!=='spell')s.early=false;
    }
    if(k==='lang'&&val==='de')s.att='dark';
    if(k==='symbol'&&val!=='equip')s.early=false;
    controls();
    $('set-'+k)?.focus({ preventScroll:true });
    paint();
  };
  $('settings').onclick=e=>{
    const button=e.target.closest('[data-dir]');
    if (!button)return;
    const k=Number(button.dataset.dir),dirs=new Set(current.spec.arrows);
    if (dirs.has(k)) dirs.delete(k);else dirs.add(k);
    current.spec.arrows=[...dirs].sort((a,b)=>a-b);
    controls();paint();
    $('settings').querySelector('[data-dir="'+k+'"]')?.focus({ preventScroll:true });
  };
  $('presets').innerHTML=Object.keys(presets).map(k=>'<button data-preset="'+k+'">'+labels[k]+'</button>').join('');
  $('presets').onclick=e=>{if(e.target.dataset.preset)preset(e.target.dataset.preset);};
  $('resetPlan').onclick=()=>preset(current.name,current.custom);
  $('stack').onclick=e=>{
    const button=e.target.closest('[data-layer]');
    if(!button||!current.plan)return;
    const at=current.plan.layers[Number(button.dataset.ordinal)];
    open(at.id,[...new Set(current.plan.layers.map(l=>l.id))],at);
  };
  const resetArt=()=>{
    if(current.url)URL.revokeObjectURL(current.url);
    current.url=null;
    $('artInput').value='';
    $('artName').textContent='只显示在预览底层';
    $('removeArt').hidden=true;
    stage.illustration(null,null);
  };
  $('artInput').onchange=async e=>{
    const file=e.target.files[0];
    if(!file)return;
    if(!['image/png','image/jpeg','image/webp','image/avif'].includes(file.type)){
      tip('请选择 PNG、JPEG、WebP 或 AVIF');return;
    }
    const stamp=++artLoad;
    const url=URL.createObjectURL(file);
    const image=new Image();
    image.src=url;
    try{
      await image.decode();
      if(stamp!==artLoad){URL.revokeObjectURL(url);return;}
      resetArt();
      current.url=url;
      $('artName').textContent=file.name+' · 仅在本机预览';
      $('removeArt').hidden=false;
      if(current.plan)showArt(current.plan);
    }catch{
      URL.revokeObjectURL(url);
      tip('无法读取这张插画');
    }
  };
  $('removeArt').onclick=()=>{artLoad++;resetArt();};
  const basename=()=>{
    const s=current.spec;
    if(current.plan.family!=='field-center')return current.plan.family+'-'+current.plan.frame;
    return s.frame==='back'?['field-center','back',s.logo,s.background,s.center].join('-'):['field-center','front',s.lang,s.background].join('-');
  };
  $('saveSvg').onclick=()=>{if(current.raw)save(current.raw,basename()+'.svg');};
  $('saveJson').onclick=()=>{if(current.raw)save(JSON.stringify(current.spec,null,2)+'\n',basename()+'.json','application/json');};
  return { start(custom){
    if(custom)preset(custom==='fc'||custom==='fc-back'?'fc':custom==='kr'||custom==='kr-trap'?'trap':custom==='kr-spell'?'spell':custom==='tcg'?'back':'normal',custom);
    else if(!current.spec)preset('normal');
    else if(current.raw)stage.fit();
  } };
}
