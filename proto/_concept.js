/* Общее для трёх макетов концепции (Глубина, Окна, Пустой лист): данные, цвет капли, раскладка по уровням.
   Берёт helpers приложения: _matCode, _matPct, stockState, gpr, хватитДней, срокХватит, plural, esc, sortMats, todayISO. */
/* база DB объявлена в store.js приложения; старые макеты без него создают её при загрузке */
const NF=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1});
const NF0=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0});
/* цвет пряди: уровень тона (1 чёрный … 12 суперблонд) + первое направление (.1 пепел, .3 золото…) */
const ТОН=['#1c1512','#2e211b','#432d23','#5a3e2d','#75523a','#93704d','#b18b63','#cba97f','#e0c59d','#efdcba','#f5e8cf','#f8efdf'];
const НАПР={1:'#8c99ab',2:'#8d6fa3',3:'#d6a73c',4:'#c8682a',5:'#8f3535',6:'#b52530',7:'#6e5a38',8:'#6f86b4'};
const hx=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const mix=(a,b,t)=>{ const x=hx(a),y=hx(b); return '#'+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,'0')).join(''); };
const sh=(c,k)=>k<0?mix(c,'#000000',-k):mix(c,'#ffffff',k);
function цвет(m){
  const c=_matCode(m);
  if(m.тип==='краска' && c){
    const [l,t='']=c.split('.'), lv=+l, d=+t[0]||0;
    if(lv===0) return d? НАПР[d]||'#cfcfcf' : '#dcdcd8';
    const base=ТОН[Math.min(12,Math.max(1,lv))-1];
    return d? mix(base, НАПР[d]||base, lv>=8?.35:.25) : base;
  }
  if(/желт/i.test(m.название)) return '#e3bf3c';
  if(/син/i.test(m.название)) return '#3d5ba8';
  if(/розов/i.test(m.название)) return '#df7a9b';
  if(m.тип==='оксид') return '#f3f1ec';
  return '#e6e2d8';
}
const vars=c=>`--c:${c};--c1:${sh(c,-.26)};--c2:${sh(c,.14)}`;
const серия=m=>/lumia/i.test(m.название)?'Lumia':/^краска bb\b/i.test(m.название)?'BB':null;
const уровень=m=>{ const c=m.тип==='краска'&&_matCode(m); return c? +c.split('.')[0] : null; };
const нет=m=>m.остаток_г<=0, мало=m=>m.остаток_г>0 && stockState(m).badge==='r', исход=m=>!нет(m)&&!мало(m)&&stockState(m).badge==='a';
const срочно=m=>нет(m)||мало(m);
/* номер оттенка — крупно; серия или бренд — мелко; для оксидов и прочего — название */
function имя(m){
  const c=_matCode(m);
  if(m.тип==='краска' && c) return c;
  if(m.тип==='оксид'){ const p=_matPct(m); if(p) return p.replace('.',',')+' %'; }
  return m.название.replace(/^краска\s+/i,'').replace(/^прямой\s+пигмент/i,'Пигмент').replace(/\s*\([^)]*\)\s*$/,'').replace(/\s*[·•].*$/,'');
}
function подпись(m){
  const c=_matCode(m);
  if(m.тип==='краска' && c){
    const s=m.название.replace(/^краска\s+/i,'').replace(c,'').replace(/\s+/g,' ').trim();
    return s || m.бренд || '';
  }
  return (m.бренд||'').replace(/^—$/,'');
}
function статус(m){
  const уп=m.остаток_г/(m.нетто_г||1), дн=хватитДней(m,DB.works,todayISO());
  return нет(m)?'закончилась':мало(m)?'мало, заказать':исход(m)?'на исходе':уп>=1.05?`${NF.format(уп)} упаковки`:дн&&дн<365?'хватит на '+срокХватит(дн):'';
}
const доля=m=>Math.max(0,Math.min(1,m.остаток_г/(m.нетто_г||1)));
const РАНГ=m=>({Lumia:0,BB:1}[серия(m)]??2);
const поКоду=(a,b)=>РАНГ(a)-РАНГ(b)||(_matCode(a)||'').localeCompare(_matCode(b)||'',undefined,{numeric:true})||a.название.localeCompare(b.название,'ru');
/* краска: уровни сверху вниз (12 … 1), потом нулевой уровень, потом без номера */
function полки(краска){
  const out=[];
  const уровни=[...new Set(краска.map(уровень).filter(l=>l>0))].sort((a,b)=>b-a);
  for(const l of уровни) out.push({id:l, n:String(l), items:краска.filter(m=>уровень(m)===l).sort(поКоду)});
  const ноль=краска.filter(m=>уровень(m)===0);
  if(ноль.length) out.push({id:0, n:'0', items:ноль.sort(поКоду)});
  const без=краска.filter(m=>уровень(m)===null);
  if(без.length) out.push({id:'x', n:'Другие', w:1, items:без.sort(поКоду)});
  return out;
}
const СУММА=()=>DB.materials.reduce((s,m)=>s+m.остаток_г*gpr(m),0);
const ДАТА=()=>new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long'}).format(new Date());
function загрузи(cb){ fetch('../data/proto.json').then(r=>r.json()).then(d=>{ DB=d; cb(); }); }
/* меню — одно на три макета: пять разделов, активный — Склад */
const ИКОНКИ={
  'Склад':'<rect x="7" y="2.6" width="10" height="3.4" rx="1.4"/><rect x="5.6" y="6" width="12.8" height="15.4" rx="3.2"/><path d="M5.6 12h12.8"/>',
  'Услуги':'<circle cx="6" cy="6.6" r="2.6"/><circle cx="6" cy="17.4" r="2.6"/><path d="M8.3 8.1 20 18M8.3 15.9 20 6"/>',
  'Работы':'<rect x="3.6" y="5" width="16.8" height="16" rx="3.2"/><path d="M3.6 9.4h16.8M8 3v3.2M16 3v3.2"/>',
  'Расход':'<rect x="3.5" y="6.5" width="17" height="13" rx="3"/><path d="M15.5 12.2h3.2v3h-3.2a1.5 1.5 0 0 1 0-3Z"/>',
  'Отчёт':'<path d="M4 20.2h16M6.5 17v-5M12 17V8M17.5 17V5"/>'};
const ДОК=()=>`<nav class="dock" aria-label="Разделы">${Object.entries(ИКОНКИ).map(([n,p],i)=>`<button type="button" aria-label="${n}"${i?'':' aria-current="page"'}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${p}</svg></button>`).join('')}</nav>`;
const ЛУПА='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>';
