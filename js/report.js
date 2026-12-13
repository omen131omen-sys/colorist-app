/* ==================== ЦЕХ «ОТЧЁТ» ====================
   Аналитика за период: выручка, расход, прибыль, доход в час, сезонность, услуги, «Внимание».
   Только читает DB. Подробно: docs/workshops/report.md */

/* ==================== ОТЧЁТ (аналитика) ==================== */
let _repPeriod='month';
let _repMat='г';   // «Материалы за период»: 'г' — по граммам, 'руб' — по деньгам
const MONTHS_SHORT=['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
function setRepPeriod(p){ _repPeriod=p; document.getElementById('view').innerHTML=renderReport(); }
function setRepMat(k){ _repMat=k; const y=window.scrollY; document.getElementById('view').innerHTML=renderReport(); window.scrollTo(0,y); }
/* Период для заголовков блоков: «за ноябрь», «за ноябрь 2025», «за всё время» */
function заПериод(p){ return p==='month' ? 'за '+monthLabel().toLowerCase() : 'за всё время'; }
/* …и «в ноябре», «в ноябре 2025» — для «Загрузки» */
const MONTHS_IN=['январе','феврале','марте','апреле','мае','июне','июле','августе','сентябре','октябре','ноябре','декабре'];
function вПериод(p){
  if(p!=='month') return 'за всё время';
  const f=periodRange('month').from, г=+f.slice(0,4);
  return 'в '+MONTHS_IN[+f.slice(5,7)-1]+(г!==new Date().getFullYear()?' '+г:'');
}
const ДНИ_НЕДЕЛИ=['пн','вт','ср','чт','пт','сб','вс'];
function workHours(w){ const t = w.время || ((sById(w.услуга_id)||{}).время_мин) || 0; return t/60; }
/* Верхний блок Отчёта — общий для обоих оформлений: считаем в одном месте, рисует каждое по-своему.
   Маржа — только у работ с себестоимостью (margCounted), и процент — от выручки этих же работ:
   работы до границы DB._маржа_с без себестоимости иначе занизили бы процент своей выручкой.
   маржаС — граница, если в периоде есть работы до неё: под маржой подпись «по работам с …»,
   иначе выручка и маржа выглядят как числа об одних и тех же работах.
   Маржа (с работ) и прибыль (выручка − все траты) — разные метрики, см. docs/architecture.md. */
function сводкаПериода(works, exps){
  const выручка=works.reduce((s,w)=>s+w.цена,0);
  const расход=exps.reduce((s,e)=>s+(e.сумма||0),0);
  const сМаржой=works.filter(margCounted);
  const маржа=сМаржой.length ? сМаржой.reduce((s,w)=>s+(w.маржа||0),0) : null;
  const выручкаСМаржой=сМаржой.reduce((s,w)=>s+w.цена,0);
  const часов=works.reduce((s,w)=>s+workHours(w),0);
  return {выручка, расход, прибыль:выручка-расход, маржа,
    маржаС: сМаржой.length<works.length ? DB._маржа_с : null,
    маржаПроц: маржа!=null && выручкаСМаржой ? Math.round(маржа/выручкаСМаржой*100) : null,
    работ:works.length, часов:Math.round(часов*10)/10,
    срЧек: works.length ? выручка/works.length : 0, вЧас: часов ? выручка/часов : 0};
}
/* Выручка по месяцам — за всё время, последние n месяцев, в которых были работы. Прибыль месяца —
   как в верхнем блоке: выручка − все траты этого месяца. текущий — 'ГГГГ-ММ' выбранного месяца
   (в режиме «Всё время» — null): его столбик — акцент, чтобы найти глазами месяц из шапки. */
function месяцыОтчёта(works, exps, текущий, n=8){
  const выр={}, рас={};
  works.forEach(w=>{ const k=(w.дата||'').slice(0,7); выр[k]=(выр[k]||0)+(w.цена||0); });
  exps.forEach(e=>{ const k=(e.дата||'').slice(0,7); рас[k]=(рас[k]||0)+(e.сумма||0); });
  const ключи=Object.keys(выр).sort().slice(-n);
  const лучший=ключи.reduce((a,b)=>выр[b]>выр[a]?b:a, ключи[0]);
  return ключи.map(k=>({ключ:k, выручка:выр[k], прибыль:выр[k]-(рас[k]||0), лучший:k===лучший, текущий:k===текущий}));
}
/* «127 к» над столбиком и «+127 к» / «−8 к» под месяцем: в узкой колонке полное число не влезает */
function кКратко(v, знак){
  const a=Math.abs(v), t=a>=1000 ? Math.round(a/1000)+' к' : String(Math.round(a));
  return (v<0?'−':знак&&v>0?'+':'')+t;
}
/* Материалы за период: сколько ушло в работы и на сколько ₽, топ-n по граммам или по деньгам (по).
   Граммы — факт_граммы шага: столько ушло в работу и по ним считана себестоимость (списано со склада
   бывает меньше, если остаток упёрся в ноль). Деньги — по цене шага на день работы (цена_г), у шагов
   до 12.12 — по текущей цене склада, как в calcCost. Легаси-оксид шага — строкой своего материала.
   Равные — по второй мере, чтобы порядок не зависел от порядка работ. */
function _материалыСырые(works){
  const out={};
  const add=(id, имя, г, цг)=>{ if(!(г>0)) return; const m=mById(id), k=id||('?'+(имя||''));
    const o=out[k]=out[k]||{id, название:m?m.название:(имя||'Материал'), оксид:!!m&&m.тип==='оксид', г:0, руб:0};
    o.г+=г; o.руб+=г*(цг!=null?цг:(m?gpr(m):0)); };
  works.forEach(w=>(w.шаги||[]).forEach(s=>{ if(!s) return;
    add(s.материал_id, s.название, +s.факт_граммы||0, s.цена_г);
    if(s.оксид_id) add(s.оксид_id, '', +s.факт_оксида||0, null); }));
  return Object.values(out);
}
function топМатериалов(works, по='г', n=10){
  const а=по==='руб'?'руб':'г', б=а==='г'?'руб':'г';
  return _материалыСырые(works).sort((x,y)=>y[а]-x[а] || y[б]-x[б] || x.название.localeCompare(y.название,'ru'))
    .slice(0,n).map(o=>({...o, г:округлиГ(o.г), руб:Math.round(o.руб)}));
}
/* Сумма справа у «Материалов за период» — деньги по всем материалам шагов, не только по топу: та же
   величина, что строки «по деньгам», сложенные целиком. Себестоимость работ сюда не годится — в ней
   ещё типовой расход (шампунь, мелочь), и сумма не сходилась со строками под ней. Складываем
   неокруглённые и округляем один раз: по строкам выходило на 1–2 ₽ больше (3 868 против 3 867). */
function суммаМатериалов(works){ return Math.round(_материалыСырые(works).reduce((s,o)=>s+o.руб, 0)); }
/* Загрузка по дням недели, пн…вс: сколько работ и часов (workHours) пришлось на каждый день.
   максимум — индекс дня с наибольшими часами (акцент на графике): столбик растёт по часам, и акцент
   на нём же — иначе выделен был бы не самый высокий. Равные часы (до 0,1 ч, как на экране) — больше
   работ, дальше — первый. Нет работ — −1. */
function загрузкаПоДням(works){
  const дни=ДНИ_НЕДЕЛИ.map(()=>({работ:0, часов:0}));
  works.forEach(w=>{ if(!w.дата) return; const i=(new Date(w.дата+'T00:00').getDay()+6)%7;
    дни[i].работ++; дни[i].часов+=workHours(w); });
  дни.forEach(d=>d.часов=Math.round(d.часов*10)/10);
  const максимум=дни.reduce((b,d,i)=>{ if(!d.работ) return b; if(b<0) return i; const м=дни[b];
    return d.часов>м.часов || (d.часов===м.часов && d.работ>м.работ) ? i : b; }, -1);
  return {дни, максимум, часов:Math.round(works.reduce((s,w)=>s+workHours(w),0)*10)/10};
}
/* Выбранный месяц как 'ГГГГ-ММ' — для акцента в «Выручке по месяцам»; во «Всём времени» его нет */
function выбранныйМесяц(p){ return p==='month' ? periodRange('month').from.slice(0,7) : null; }
const числоРу=v=>Math.round(v).toLocaleString('ru-RU');
function renderReport(){
  const works=DB.works.filter(w=>inPeriod(w.дата,_repPeriod));
  const exps=(DB.expenses||[]).filter(e=>inPeriod(e.дата,_repPeriod));

  const св=сводкаПериода(works, exps);
  const margWorks=works.filter(margCounted);          // маржа — только с границы DB._маржа_с

  const seg=`<div class="seg" style="margin-bottom:${_repPeriod==='month'?'8px':'12px'}">${W_PERIODS.map(([k,l])=>
    `<button class="${_repPeriod===k?'on':''}" onclick="setRepPeriod('${k}')">${l}</button>`).join('')}</div>`
    + (_repPeriod==='month'?monthNav('renderReport'):'');

  // Верхний блок — по макету «Отчёт 2.0» (13.12): выручка крупно, прибыль | маржа, строка средних.
  // Расход за период целиком — в «Расход по категориям» ниже.
  const ед=t=>`<small>${t}</small>`;
  const минусом=v=>(v<0?'−':'')+числоРу(Math.abs(v));
  let h=seg;
  h+=`<div class="stat hero2">
    <div class="lab">Выручка</div><div class="num mono big">${числоРу(св.выручка)}${ед('₽')}</div>
    <div class="two">
      <div><div class="lab">Прибыль</div><div class="num mono" style="color:${св.прибыль>=0?'var(--green)':'var(--red)'}">${минусом(св.прибыль)}${ед('₽')}</div></div>
      <div><div class="lab">Маржа</div>${св.маржа==null?'<div class="num mono muted">—</div>'
        :`<div class="num mono"${св.маржа<0?' style="color:var(--red)"':''}>${минусом(св.маржа)}${ед('₽ · '+String(св.маржаПроц).replace('-','−')+'%')}</div>`}
        ${св.маржаС?`<div class="lab mfrom">по работам с&nbsp;${fmtDay(св.маржаС).replace(' ','&nbsp;')}</div>`:''}</div>
    </div>
    <div class="four">
      <div><div class="lab">Работ</div><div class="num mono">${св.работ}</div></div>
      <div><div class="lab">Часов</div><div class="num mono">${св.часов.toLocaleString('ru-RU')}${ед('ч')}</div></div>
      <div><div class="lab">Ср. чек</div><div class="num mono">${числоРу(св.срЧек)}${ед('₽')}</div></div>
      <div><div class="lab">В час</div><div class="num mono">${числоРу(св.вЧас)}${ед('₽/ч')}</div></div>
    </div>
  </div>`;

  // Расход по категориям (за период)
  const expByCat={}; exps.forEach(e=>expByCat[e.категория]=(expByCat[e.категория]||0)+(e.сумма||0));
  const catKeys=EXP_CAT_KEYS.filter(k=>expByCat[k]).sort((a,b)=>expByCat[b]-expByCat[a]);
  if(catKeys.length){
    h+=`<div class="section-title"><span>Расход по категориям</span></div>
      <div class="card">${catKeys.map(k=>`<div class="kv"><span class="k">${EXP_CATS[k]}</span><span class="v">${money(expByCat[k])}</span></div>`).join('')}</div>`;
  }

  // Выручка по месяцам (всё время): над столбиком выручка, под месяцем — прибыль месяца;
  // выбранный месяц — заливкой и подписью брендом; лучший столбик — как остальные (два одинаково
  // тёмных путались), он назван строкой «Лучший месяц» под графиком
  const мес=месяцыОтчёта(DB.works, DB.expenses||[], выбранныйМесяц(_repPeriod));
  if(мес.length>=2){
    const max=Math.max(...мес.map(m=>m.выручка))||1, best=мес.find(m=>m.лучший);
    h+=`<div class="section-title"><span>Выручка по месяцам</span></div>
      <div class="card"><div class="mbars">${мес.map(m=>{
        const hp=Math.max(6, Math.round(m.выручка/max*100));
        return `<div class="mbar${m.текущий?' cur':''}"><div class="mbar-v">${кКратко(m.выручка)}</div>
          <div class="mbar-t"><i style="height:${hp}%;background:${m.текущий?'var(--brand)':'var(--brand-soft)'}"></i></div>
          <div class="mbar-l">${MONTHS_SHORT[+m.ключ.slice(5)-1]}</div>
          <div class="mbar-p${m.прибыль<0?' neg':''}">${кКратко(m.прибыль,true)}</div></div>`;
      }).join('')}</div>
      <div class="sm muted" style="margin-top:8px">Лучший месяц: <b style="color:var(--brand)">${MONTHS_SHORT[+best.ключ.slice(5)-1]} ${best.ключ.slice(0,4)}</b> · ${money(best.выручка)}</div></div>`;
  }

  // Материалы за период: справа — деньги по всем материалам шагов (суммаМатериалов)
  const топ=топМатериалов(works, _repMat);
  if(топ.length){
    const поР=_repMat==='руб', max=Math.max(...топ.map(o=>поР?o.руб:o.г))||1;
    h+=`<div class="section-title"><span>Материалы ${заПериод(_repPeriod)}</span><span class="mono st-v">${money(суммаМатериалов(works))}</span></div>
      <div class="seg" style="margin-bottom:8px">${[['г','по граммам'],['руб','по деньгам']].map(([k,l])=>
        `<button class="${_repMat===k?'on':''}" onclick="setRepMat('${k}')">${l}</button>`).join('')}</div>
      <div class="card">${топ.map((o,i)=>{ const г=`${fmtG(o.г)} г`, р=money(o.руб);
        return `<div class="rmat${i?' sep':''}"><div class="row between" style="gap:10px"><span class="grow ell">${esc(o.название)}</span>
          <span class="sm muted nowrap"><b class="mono" style="color:var(--ink)">${поР?р:г}</b> · ${поР?г:р}</span></div>
          <div class="bar${o.оксид?' ox':''}" style="margin-top:7px"><i style="width:${Math.max(2,Math.round((поР?o.руб:o.г)/max*100))}%"></i></div></div>`; }).join('')}</div>`;
  }

  // Загрузка по дням недели: над столбиком часы, под днём число работ; день с наибольшими часами — брендом
  if(works.length){
    const з=загрузкаПоДням(works), maxH=Math.max(...з.дни.map(d=>d.часов))||1;
    h+=`<div class="section-title"><span>Загрузка ${вПериод(_repPeriod)}</span><span class="mono st-v">${fmtG(з.часов)} ч</span></div>
      <div class="card"><div class="mbars">${з.дни.map((d,i)=>`<div class="mbar${i===з.максимум?' cur':''}"><div class="mbar-v">${d.часов?fmtG(d.часов)+' ч':'—'}</div>
          <div class="mbar-t"><i style="height:${d.часов?Math.max(6,Math.round(d.часов/maxH*100)):2}%;background:${i===з.максимум?'var(--brand)':'var(--brand-soft)'}"></i></div>
          <div class="mbar-l">${ДНИ_НЕДЕЛИ[i]}</div><div class="mbar-p">${d.работ}</div></div>`).join('')}</div></div>`;
  }

  // По услугам
  const bySvc={};
  works.forEach(w=>{ const o=bySvc[w.услуга_назв]=bySvc[w.услуга_назв]||{n:0,rev:0,marg:0,mn:0,mRev:0};
    o.n++; o.rev+=w.цена;
    if(margCounted(w)){ o.mn++; o.mRev+=w.цена; o.marg+=(w.маржа||0); } });
  const keys=Object.keys(bySvc);
  if(keys.length){
    const byRev=[...keys].sort((a,b)=>bySvc[b].rev-bySvc[a].rev);
    const topFreq=[...keys].sort((a,b)=>bySvc[b].n-bySvc[a].n)[0];
    const maxRev=bySvc[byRev[0]].rev;
    h+=`<div class="section-title"><span>По услугам</span></div>`;
    h+=`<div class="sm muted" style="margin:-4px 2px 8px">💰 Больше всех приносит: <b>${esc(byRev[0])}</b> · 🔁 чаще всего: <b>${esc(topFreq)}</b></div>`;
    byRev.forEach(k=>{const o=bySvc[k]; const rp=o.mRev?Math.round(o.marg/o.mRev*100):0;
      h+=`<div class="card">
        <div class="row between">
          <div class="grow"><div class="title ell">${esc(k)}</div>
            <div class="sm muted">${o.n} ${plural(o.n,'работа','работы','работ')} · ср. чек ${money(o.rev/o.n)}</div></div>
          <div style="text-align:right"><div class="title mono">${money(o.rev)}</div>
          ${o.mn?`<div class="xs" style="color:${margLevel(o.marg,o.mRev).c}">маржа ${rp}%</div>`:''}</div>
        </div>
        <div class="bar" style="margin-top:9px"><i style="width:${Math.max(4,Math.round(o.rev/maxRev*100))}%"></i></div>
      </div>`;
    });
  } else h+=`<div class="empty"><div class="em">📊</div><div class="sm">За период работ нет</div></div>`;

  // Итоги за всё время
  const allRev=DB.works.reduce((s,w)=>s+w.цена,0);
  const allSpend=(DB.expenses||[]).reduce((s,e)=>s+(e.сумма||0),0);
  const matSpend=(DB.expenses||[]).filter(e=>e.категория==='материалы').reduce((s,e)=>s+e.сумма,0);
  const stockVal=DB.materials.reduce((s,m)=>s+m.остаток_г*gpr(m),0);
  h+=`<div class="section-title"><span>Итоги за всё время</span></div>
    <div class="card">
      <div class="kv"><span class="k">Общая выручка</span><span class="v">${money(allRev)}</span></div>
      <div class="kv"><span class="k">Общий расход</span><span class="v">${money(allSpend)}</span></div>
      <div class="kv"><span class="k">Из них закуп материалов</span><span class="v">${money(matSpend)}</span></div>
      <div class="kv"><span class="k">Прибыль (касса)</span><span class="v" style="color:${allRev-allSpend>=0?'var(--green)':'var(--red)'}">${money(allRev-allSpend)}</span></div>
      <div class="kv"><span class="k">Заморожено в складе</span><span class="v">${money(stockVal)}</span></div>
      <div class="kv"><span class="k">Вложено в оборудование</span><span class="v">${money(equipTotal())}</span></div>
    </div>`;

  // Внимание
  const minusN=margWorks.filter(w=>w.маржа<0).length;
  let wasteG=0, wasteR=0;
  works.forEach(w=>{ if(!w.остаток_смеси_г) return; let totG=0,totC=0;
    (w.шаги||[]).forEach(st=>{ const m=mById(st.материал_id); if(m){ totG+=st.факт_граммы; totC+=st.факт_граммы*gpr(m);
      const ox=st.оксид_id?mById(st.оксид_id):null; if(ox){ totG+=st.факт_оксида; totC+=st.факт_оксида*gpr(ox);} } });
    if(totG>0){ wasteG+=w.остаток_смеси_г; wasteR+=w.остаток_смеси_г/totG*totC; } });
  if(minusN||wasteG){
    h+=`<div class="section-title"><span>Внимание</span></div><div class="card">
      <div class="kv"><span class="k">Работы в минус</span><span class="v" style="color:${minusN?'var(--red)':'var(--green)'}">${minusN?minusN+' 🔴':'нет'}</span></div>
      <div class="kv"><span class="k">Смесь в отход</span><span class="v">${fmtG(wasteG)} г ≈ ${money(wasteR)}</span></div>
    </div>`;
  }
  h+=`<div style="height:12px"></div>`;
  return h;
}
