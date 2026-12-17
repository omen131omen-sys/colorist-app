/* Проверка вёрстки в браузере (не node --test): Playwright MCP → browser_run_code_unsafe
   с filename = <проект>/tests/ui/layout-check.js. Перед запуском в корне проекта — сервер с длинной
   очередью (обычный http.server держит 5 соединений, на Windows часть из 13 скриптов отбивается):
     python -c "import http.server as h; h.ThreadingHTTPServer.request_queue_size=64; h.test(HandlerClass=h.SimpleHTTPRequestHandler, ServerClass=h.ThreadingHTTPServer, port=8793, bind='127.0.0.1')"
   открыть http://127.0.0.1:8793/, загрузить копию её данных (⚙️ → «Восстановить из копии») и выбрать
   оформление (⚙️ → Оформление): проверяется то, что выбрано, — розовое и «Отлив» гонять отдельно.
   Ловит: текст вылезает/обрезан/налезает, плашки вплотную, кнопки в ряд разной высоты,
   кнопка без размера (видимая, но уже или ниже 20 px — нажать нечем), кнопка без значка
   (button/.iconbtn/.btn без текста, svg/img и картинки из css — непонятно, что нажимаешь) —
   на всех экранах и шторках, ширины 375/390/430. Правило «сообщение закрывает шапку» было
   у «стекла»; в розовом и «Отливе» сообщение нарочно внизу экрана — правило снято.
   Ответ — строка «проверено N элементов, M экранов, K шторок из L», затем «НАРУШЕНИЙ НЕТ» или список.
   L — все шторки из sheets на всех ширинах; не открывшаяся — нарушение «не открылась шторка …»
   под ключом ширины (с текстом ошибки, если вызов упал).
   Если элементов меньше 50 — «ПРОВЕРКА СЛЕПАЯ»: селекторы разошлись с разметкой, «нарушений нет»
   ничего бы не значило. Некоторые шторки ищут материалы с её данных («шаг 1»).

   Что обходим: все элементы body, кроме #splash (заставка, к запуску удалена) и #foam (декоративные
   круги «Отлива», текста нет). Не перечисляем корни (#app, .tabbar, #fabWrap, #sheetBg, #confirmBg,
   #toast, #dock, #rail) поимённо: прошлый список корней (#phone, #tabbar, #radial) остался от
   «стеклянной» разметки, перестал совпадать — и проверка отвечала «нарушений нет», не видя
   ни одного элемента. Новый корень в разметке будет проверен сам, без правки этого файла. */
async (page) => {
  // браузер любит держать старые файлы: каждый запрос — с проверкой свежести
  await page.unroute('**/*').catch(() => {});
  await page.route('**/*', route => route.continue({ headers: { ...route.request().headers(), 'cache-control': 'no-cache', pragma: 'no-cache' } }));
  await page.reload(); await page.waitForTimeout(1800);
  // выборНорм — из последних (задание 31): нет её — браузер отдал старые файлы
  if (await page.evaluate(() => typeof выборНорм) !== 'function') return 'СТАРЫЕ ФАЙЛЫ — проверка не запускалась';
  const check = () => page.evaluate(() => {
    const out = [];
    // контейнеры с фоном или рамкой, внутри которых стоит текст: розовое, затем «Отлив»
    const BOX = '.card,.chip,.stat,.step-card,.btn,.badge,.sheet,.confirm,.toast,.iconbtn,.alert-chip,.seg,.kv,.sgroup,.srow,.orow,.pick,.tabbar,button,'
      + '.mc,.sv,.wk,.day,.eq,.esum,.msum,.hero2,.hero2 b,.hero2 .num,.rk,.mb,.sg,.addsvc,.empty-w,.o-empty';
    const vis = el => { let r = el.getBoundingClientRect(); let x0 = r.left, y0 = r.top, x1 = r.right, y1 = r.bottom;
      for (let p = el.parentElement; p; p = p.parentElement) { const cs = getComputedStyle(p);
        if (/(auto|hidden|scroll)/.test(cs.overflow + cs.overflowY + cs.overflowX)) { const b = p.getBoundingClientRect();
          x0 = Math.max(x0, b.left); y0 = Math.max(y0, b.top); x1 = Math.min(x1, b.right); y1 = Math.min(y1, b.bottom); } }
      return { left: x0, top: y0, right: x1, bottom: y1, ok: x1 - x0 > 1 && y1 - y0 > 1 }; };
    // закрытые окна лежат в разметке всегда — их текст не считаем
    const скрыт = el => el.closest('#splash, #foam, .sheet-bg:not(.open), .confirm-bg:not(.open), .toast:not(.show)');
    // открыто окно — экран под ним закрыт вуалью: проверяем только окна, иначе нарушение экрана
    // повторялось бы в каждой шторке
    const окно = document.querySelector('#sheetBg.open, #confirmBg.open') ? 1 : 0;
    const все = [...document.querySelectorAll('body *')].filter(el => !скрыт(el) && (!окно || el.closest('#sheetBg, #confirmBg, #toast')));
    const leaf = все.filter(el => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      return [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && vis(el).ok;
    });
    const name = el => '«' + [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(' ').slice(0, 26) + '»';
    for (const el of leaf) {
      const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
      if (cs.textOverflow !== 'ellipsis' && el.scrollWidth > el.clientWidth + 1 && cs.overflow !== 'visible') out.push('обрезан ' + name(el));
      const own = el.parentElement && el.parentElement.closest(BOX);
      if (own) { const b = own.getBoundingClientRect();
        if (r.left < b.left - 1 || r.right > b.right + 1) out.push('вылезает ' + name(el) + ' из ' + (own.className ? '.' + own.className.split(' ')[0] : own.tagName.toLowerCase())); }
      if (el.matches(BOX) && el.scrollWidth > el.clientWidth + 1) out.push('шире плашки ' + name(el));
    }
    // свои слои: шапка (sticky), таб-бар и нижние кнопки, меню и шкала «Отлива» висят над списком —
    // список проходит под ними нарочно; окна — поверх всего
    const layer = e => e.closest('header.top') ? 7 : e.closest('.tabbar') ? 1 : e.closest('#fabWrap') ? 6 : e.closest('#dock') ? 3
      : e.closest('#rail') ? 8 : e.closest('#sheetBg') ? 2 : e.closest('#toast') ? 4 : e.closest('#confirmBg') ? 5 : 0;
    // по строке текста отдельно: у слова, перенесённого на вторую строку, общая рамка двух строк
    // накрывает соседний текст первой строки, хотя буквы не встречаются
    const textRects = el => { const rg = document.createRange(); rg.selectNodeContents(el); const v = vis(el);
      return [...rg.getClientRects()].filter(r => r.width && r.height).map(r => ({ left: Math.max(r.left, v.left), top: Math.max(r.top, v.top), right: Math.min(r.right, v.right), bottom: Math.min(r.bottom, v.bottom) })); };
    const рамки = leaf.map(textRects), слои = leaf.map(layer);
    const встреча = (ra, rb) => Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left) > 2 && Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top) > 2;
    for (let i = 0; i < leaf.length; i++) for (let j = i + 1; j < leaf.length; j++) {
      const a = leaf[i], b = leaf[j]; if (слои[i] !== слои[j] || a.contains(b) || b.contains(a)) continue;
      if (рамки[i].some(ra => рамки[j].some(rb => встреча(ra, rb)))) out.push('наложение ' + name(a) + ' × ' + name(b));
    }
    // строки: части одной строки не налезают друг на друга и не уходят за её край
    // (шапка розового — не строка: шестерёнка в ней стоит поверх, абсолютно)
    все.filter(el => el.matches('.row, .srow, .orow, .kv, .cap, .mc .hd, .mc .row, .sv, .wk .hd, .wk .ft, .eq')).forEach(row => {
      const kids = [...row.children].filter(k => k.getBoundingClientRect().width > 0 && !k.matches('svg'));
      for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
        const ra = kids[i].getBoundingClientRect(), rb = kids[j].getBoundingClientRect();
        if (Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left) > 1 && Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top) > 1)
          out.push('налезают ' + (kids[i].className || kids[i].tagName) + ' × ' + (kids[j].className || kids[j].tagName) + ' в .' + row.className.split(' ')[0]);
      }
      const b = row.getBoundingClientRect();
      // повёрнутое (стрелка ▸ раскрытой группы) не меряем: рамка после поворота шире самого значка
      [...row.children].forEach(k => { if (getComputedStyle(k).transform !== 'none') return;
        const r = k.getBoundingClientRect(); if (r.width && r.right > b.right + 1) out.push('за край .' + row.className.split(' ')[0] + ': ' + (k.className || k.tagName)); });
    });
    // плашки (фон или рамка), стоящие вплотную или налезающие на соседнюю плашку: зазор меньше 4 px;
    // полоски, шкалы и прядь «Отлива» — не плашки, они вплотную нарочно
    const плашка = el => {
      if (el.closest('svg, .bar, .grab, .strand, .trk, .tick, #rail, .puck')) return false;
      const r = el.getBoundingClientRect(); if (r.width < 24 || r.height < 20) return false;
      if (!vis(el).ok) return false;
      const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      const a = (cs.backgroundColor.match(/[\d.]+/g) || [0, 0, 0, 0]); const alpha = a.length > 3 ? +a[3] : 1;
      // внутренняя тень (inset) — это линия-разделитель строк списка в «Отливе», не плашка
      const тень = cs.boxShadow !== 'none' && cs.boxShadow.split(/,(?![^(]*\))/).some(s => !/inset/.test(s));
      return alpha > 0.02 || cs.backgroundImage !== 'none' || parseFloat(cs.borderTopWidth) > 0 || тень;
    };
    const именем = el => (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').join('.') : el.tagName.toLowerCase()) + ' «' + (el.textContent || '').trim().slice(0, 22) + '»';
    // кнопка без размера: видна, а нажать некуда. У пустой кнопки (отметка, значок) нет текста —
    // правила выше её не видят; так в «Отливе» отметки «Заказать» были 0×0: otliv.css не знал .box
    все.filter(el => el.matches('button, .box, .btn, [onclick], [data-act]')).forEach(el => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || !el.getClientRects().length) return;
      const r = el.getBoundingClientRect();
      if (r.width < 20 || r.height < 20) out.push(`кнопка без размера (${Math.round(r.width)}×${Math.round(r.height)}): ${именем(el)}`);
    });
    // кнопка без значка: размер есть, а внутри пусто — ни текста, ни svg/img, ни картинки из css
    // (фон, ::before/::after — галочка флажка рисуется рамкой пустого ::after). Так в «Отливе» чистка
    // эмодзи съедала ✕ — пустые кружки «Убрать строку». Флажок .box пустой, когда снят, — так задумано.
    const картинкаCss = el => getComputedStyle(el).backgroundImage !== 'none'
      || ['::before', '::after'].some(p => !/^(none|normal)$/.test(getComputedStyle(el, p).content));
    все.filter(el => el.matches('button, .iconbtn, .btn') && !el.matches('.box')).forEach(el => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || !el.getClientRects().length) return;
      if (el.textContent.trim() || el.querySelector('svg, img') || картинкаCss(el)) return;
      out.push(`кнопка без значка: ${именем(el)}${el.getAttribute('onclick') ? ' → ' + el.getAttribute('onclick').slice(0, 40) : ''}`);
    });
    все.forEach(p => {
      const kids = [...p.children].filter(плашка);
      for (let i = 0; i < kids.length - 1; i++) {
        const a = kids[i].getBoundingClientRect(), b = kids[i + 1].getBoundingClientRect();
        const dx = Math.max(b.left - a.right, a.left - b.right), dy = Math.max(b.top - a.bottom, a.top - b.bottom);
        const зазор = Math.max(dx, dy);
        if (зазор < 4) out.push(`вплотную (${Math.round(зазор)} px): ${именем(kids[i])} / ${именем(kids[i + 1])}`);
      }
    });
    // кнопки в одном ряду — одной высоты
    все.forEach(p => {
      const cs = getComputedStyle(p); if (cs.display !== 'flex' && cs.display !== 'grid') return;
      const btns = [...p.children].filter(k => k.matches('.btn') && k.getBoundingClientRect().width > 0 && vis(k).ok);
      for (let i = 0; i < btns.length - 1; i++) {
        const a = btns[i].getBoundingClientRect(), b = btns[i + 1].getBoundingClientRect();
        if (Math.abs(a.top - b.top) < a.height && Math.abs(a.height - b.height) > 2)
          out.push(`кнопки разной высоты: «${btns[i].textContent.trim().slice(0, 18)}» ${Math.round(a.height)} / «${btns[i + 1].textContent.trim().slice(0, 18)}» ${Math.round(b.height)}`);
      }
    });
    return { out: [...new Set(out)], n: leaf.length, окно };
  });
  const res = {};
  let N = 0, всегоШторок = 0; const экраны = new Set(), шторки = new Set();
  const учесть = (key, r, шторка) => {
    r.out.forEach(x => (res[key] = res[key] || new Set()).add(x));
    N += r.n; if (r.n) (шторка ? (r.окно && шторки.add(key)) : экраны.add(key));
  };
  // прокручивается вся страница (window), а не внутренний контейнер
  const прокрутить = () => page.evaluate(() => { const y = scrollY; scrollBy(0, 600); return scrollY > y; });
  for (const W of [375, 390, 430]) {
    await page.setViewportSize({ width: W, height: 844 });
    // Работы, Расход и Отчёт — за текущий месяц и за всё время: копия данных обычно старше месяца,
    // и одним текущим месяцем проверялся бы только пустой экран
    const вкладки = [['stock'], ['services'], ['works', 'month'], ['works', 'all'], ['expenses', 'month'], ['expenses', 'all'],
      ['report', 'month'], ['report', 'all'], ['settings']];
    for (const [tab, период] of вкладки) {
      await page.evaluate(([t, п]) => { closeSheet(); closeConfirm(); if (п) { _wPeriod = _expPeriod = _repPeriod = п; } go(t); }, [tab, период]);
      await page.waitForTimeout(450);
      const key = W + ' ' + tab + (период === 'all' ? ' (всё время)' : '');
      for (let k = 0; k < 14; k++) {
        учесть(key, await check(), false);
        if (!(await прокрутить())) break; await page.waitForTimeout(120);
      }
    }
    await page.evaluate(() => { _wPeriod = _expPeriod = _repPeriod = 'month'; });
    /* выдуманные строки норм (бренд, группа, длинные названия) — кладутся в DB только в памяти этой проверки */
    const НОРМЫ_ПРОВЕРКИ = "[{id:'lc1',название:'Кондиционер Color Save для окрашенных волос',бренд:'Sorbet Lab Professional',группа:'Кондиционеры для окрашенных',ед:'г',цена_уп:1700,г_уп:300,цена:5.67,накидка:0},"
      + "{id:'lc2',название:'Шампунь Hydra',бренд:'Nuvola',группа:'Шампуни',ед:'г',цена_уп:1350,г_уп:250,цена:5.4,накидка:0},"
      + "{id:'lc3',название:'Перчатки нитриловые одноразовые, пара',группа:'Штучное',ед:'шт',цена:14,накидка:0}].forEach(n=>{ if(!нById(n.id)) DB.нормы.push(n); }); ";
    const sheets = {
      material: "matSheet(sortMats(DB.materials)[0].id)",
      materialLong: "matSheet(DB.materials.find(m=>m.нетто_г>=1000).id)",
      newWork: "newWork(); document.getElementById('nw_formula').value='6.2 (30гр) + 6.1 (15гр) + 1,5% (68гр) + 12.11 (5гр)'; parseFormula()",
      incoming: "incomingSheet()",
      incomingParsed: "_inc=null; incomingSheet(); document.getElementById('inc_text').value='Кислотная смывка шаг 1 1 шт 1500\\nLumia 7.34 2 шт 1784\\nОксид 6% 1 уп 450\\n9.99 1 шт 800'; _inc.text=document.getElementById('inc_text').value; incParse()",
      // «Завести склад списком»: пустая, сверка образца, сверка с ошибками (опечатка, без цены, мусор);
      // новый материал — с кнопкой «Списком» в подвале
      stockList: "_список=null; складСпискомSheet()",
      stockListSample: "_список=null; складСпискомSheet(); document.getElementById('sp_text').value=ОБРАЗЕЦ_СКЛАДА; спРазобрать()",
      stockListErrors: "_список=null; складСпискомSheet(); document.getElementById('sp_text').value='Хелен Сьюард Lumia 100мл 892р\\n6,2 ; 6.1 40гр ; 7.34;8.3 15 гр\\nLumai 9.1\\nEstel Essex 60 мл\\n7/1, 8.0\\nОксид 1,5%  3% 6 %\\nКислотная смывка шаг 1\\n9.12 20\\nкупить ещё!!!'; спРазобрать()",
      // длинный список с ошибками всех видов (опечатка бренда, «Essex» у двух брендов, другая фасовка,
      // минус в остатке, голые числа, шапка без оттенков): итог сверки в три-четыре части — на 375
      // в «Отливе» «Будет создано» налезало на него, короткий образец этого не ловил
      stockListLong: "_список=null; складСпискомSheet(); document.getElementById('sp_text').value='Helen Sevard Lumia 100 мл 892\\n6.2, 6.1 40, 7.34, 8.3 15, 9.1, 10.1\\nEstel Essex 60 мл 450\\n7.1, 8.1\\nKapous Essex 100 мл 350\\n7.1, 8.1\\nEssex 9.1\\nEstel Оксид 1000 мл 690\\n3%, 6%, 9%, 12%\\nEstel Оксид 150 мл 190 р\\n1,5%, 3 %\\nKapous 100 мл 350\\n6.6 -10, 6.7 500, 6.9 0, 6.7\\nSoColor 1000\\n0/00, 0.00, 1000, 7.1\\nМаска Ollin 500 мл 700\\nIgora Royal\\nLumia 100 мл\\n5.1\\nкупить ещё!!!'; спРазобрать()",
      materialNew: "editMaterial()",
      // новый материал из строки прихода списком — заготовка и «Назад»
      materialFromIncoming: "_inc=null; incomingSheet(); document.getElementById('inc_text').value='Kapous Magic Keratin 7.1 1 уп 300'; _inc.text=document.getElementById('inc_text').value; incParse(); incНовый(0)",
      // статусы у полей: минус в карточке материала и в приходе упаковкой
      materialMinus: "editMaterial(); document.getElementById('f_num').value='6.2'; document.getElementById('f_price').value='-9'; document.getElementById('f_rest').value='-5'; saveMaterialW('')",
      // карточка по типам (задание 26): окислитель — процент, смывка — название, пигмент — краска без номера;
      // варианты бренда и серии плашками под полями; пустой номер — статус
      materialOxide: "editMaterial(DB.materials.find(m=>m.тип==='оксид').id)",
      materialCare: "editMaterial(DB.materials.find(m=>m.тип==='смывка').id)",
      materialPigment: "editMaterial((DB.materials.find(m=>m.тип==='краска' && !номерМатериала(m))||DB.materials[0]).id)",
      materialSuggest: "editMaterial(); const b=document.getElementById('f_brand'); b.value='эст'; показатьПодсказки(b); const s=document.getElementById('f_series'); s.value='мажи'; показатьПодсказки(s); картНазвание()",
      materialNoNumber: "editMaterial(); document.getElementById('f_type').value='оксид'; картТип(); saveMaterialW('')",
      // приход граммами и окно «По весам»
      restock: "restockMat(DB.materials[0].id)",
      byWeight: "поВесамSheet(DB.materials[0].id); document.getElementById('vb').value='108'; весИзменён(DB.materials[0].остаток_г)",
      // сверка склада после перехода на поля: вопросы сверху; варианты серии под полем
      reconcile: "сверкаСкладаSheet()",
      reconcileSuggest: "сверкаСкладаSheet(); const s=document.getElementById('svs0'); if(s){ s.value='de'; показатьПодсказки(s); }",
      restockMinus: "restockMat(DB.materials[0].id); document.getElementById('rq').value='-1'; document.getElementById('rs').value='-100'; doRestockMat(DB.materials[0].id)",
      // строка формулы (задание 27): кандидаты кнопками (два номера, два процента, длинные названия смывок, пять
      // пигментов — три кнопки и «ещё…»), чужой бренд, «нет на складе» с «Завести», ничего не нашлось;
      // «Запомнить» под строкой после выбора руками; словарь в Настройках
      formulaQuestions: "_черновикРаботы=null; newWork(); document.getElementById('nw_formula').value='6.2 (20гр) + 3% (45гр) + Кислотная смывка (30гр) + прямой пигмент (2гр) + Igora 6.0 (5гр) + lumia 9.9 (10гр) + Ш (30гр)'; parseFormula()",
      formulaRemember: "_черновикРаботы=null; newWork(); document.getElementById('nw_formula').value='Ш (30гр) + прямой синий (5гр)'; parseFormula(); выбратьВСтроке(0, DB.materials.find(m=>/шаг 1/.test(m.название)).id); выбратьВСтроке(1, DB.materials.find(m=>/синий/i.test(m.название)).id)",
      dictionary: "DB.словарь=[{id:'dx1',слово:'ш',материал_id:DB.materials.find(m=>/шаг 1/.test(m.название)).id},{id:'dx2',слово:'bbs18',материал_id:DB.materials[0].id}]; словарьSheet()",
      newWorkLong:"newWork(); document.getElementById('nw_formula').value='Кислотная смывка шаг 1 (30гр) + пигмент синий (2гр)'; parseFormula(); _nw.lines.forEach((l,i)=>{ if(!l.материал_id){ l.материал_id=DB.materials.find(m=>/шаг 1/.test(m.название)).id; } }); drawNewWork()",
      editMaterial: "editMaterial(DB.materials[0].id)", service: "svcSheet(DB.services[1].id)",
      editService: "editService(DB.services[1].id)",
      // в «Отливе» подробности работы — своя раскладка в общей шторке
      work: "const w=DB.works[DB.works.length-1].id; отлив() ? Отлив.работа(w) : workSheet(w)", expense: "editExpense()",
      norms: "нормыSheet()", equipment: "equipSheet()",
      // нормы расхода с брендом и группой (задание 31): строки выдуманные, длинные — только в памяти проверки
      normsOpen: НОРМЫ_ПРОВЕРКИ+"_нормыОткрыты=new Set(группыНорм(DB.нормы).map(([г])=>г)); нормыSheet()",
      normGram: НОРМЫ_ПРОВЕРКИ+"editНорма('lc1')",
      normOld: "editНорма(DB.нормы[0].id)",
      normErrors: НОРМЫ_ПРОВЕРКИ+"editНорма(''); document.getElementById('nr_pack').value='-5'; _нр.цена_уп='-5'; saveНорма()",
      normRabErrors: НОРМЫ_ПРОВЕРКИ+"editНорма(''); нрЕд('раб'); _нр.накидка='-1'; saveНорма()",
      normsPick: НОРМЫ_ПРОВЕРКИ+"_черновикРаботы=null; newWork(); _nw.нормы.push({id:'lc1',кол:12}); выборНорм(_nw.нормы, drawNewWork); группыНорм(DB.нормы).forEach(([г])=>_вн.открыто.add(г)); выборНормРис()",
      normsPickSearch: НОРМЫ_ПРОВЕРКИ+"_черновикРаботы=null; newWork(); выборНорм(_nw.нормы, drawNewWork); _вн.поиск='sorbet'; document.getElementById('vn_q').value='sorbet'; выборНормРис()",
      normsWork: НОРМЫ_ПРОВЕРКИ+"_черновикРаботы=null; newWork(); _nw.нормы.push({id:'lc1',кол:12},{id:'lc3',кол:-2}); drawNewWork(); document.getElementById('sheetBody').scrollTop=9999",
      normsService: НОРМЫ_ПРОВЕРКИ+"editService(DB.services[1].id); _se.нормы.push({id:'lc1',кол:12},{id:'lc3',кол:2}); drawSeНормы()",
      workBrand: НОРМЫ_ПРОВЕРКИ+"const w=DB.works[DB.works.length-1]; w.нормы=снимокНорм([{id:'lc1',кол:12},{id:'lc3',кол:2},...(w.нормы||[]).map(n=>({id:n.норма_id,кол:n.кол}))]); отлив() ? Отлив.работа(w.id) : workSheet(w.id)",
      serviceBrand: НОРМЫ_ПРОВЕРКИ+"const s=DB.services[1]; s.нормы=[{id:'lc1',кол:12},{id:'lc3',кол:2}]; svcSheet(s.id)", order: "открытьЗаказ()", theme: "оформлениеSheet()",
      orderMarked: "открытьЗаказ(); Object.keys(_зак.выбор).forEach(k=>{_зак.выбор[k]=true;_зак.кол[k]=12;}); перерисоватьЗаказ()",
      supplierNew: "поставщикSheet(null,'Schwarzkopf','заказ')",
      supplierWa: "поставщикSheet(); каналПоставщика('wa')",
      supplierShare: "поставщикSheet(); каналПоставщика('share')",
      supplierEdit: "поставщикSheet((DB.поставщики[0]||{}).id)",
      suppliers: "поставщикиSheet()", backup: "копияSheet()", serverConnect: "серверSheet()",
      server: "localStorage.setItem('colorist_sync', JSON.stringify({url:'https://sync.invalid', key:'x'})); серверSheet(); localStorage.removeItem('colorist_sync')",
      confirm: "confirmDo('Удалить ВСЕ данные учёта? На сервере они тоже будут стёрты. Отменить нельзя — только восстановить из копии.', ()=>{}, 'Удалить всё')",
    };
    всегоШторок += Object.keys(sheets).length;
    for (const [k, js] of Object.entries(sheets)) {
      // вызов с опечаткой в имени функции бросает ошибку — ловим, иначе падает вся проверка
      const ошибка = await page.evaluate(`closeSheet(); closeConfirm(); go('stock'); { ${js} }`).then(() => '', e => e.message.split('\n')[0]);
      await page.waitForTimeout(650);
      const key = W + ' шторка ' + k;
      let открылась = false;
      for (let s = 0; s < 10; s++) {
        const r = await check(); if (r.окно) открылась = true;
        учесть(key, r, true);
        const more = await page.evaluate(() => { const s = document.getElementById('sheetBody'); const y = s.scrollTop; s.scrollTop += 400; return s.scrollTop > y; });
        if (!more) break; await page.waitForTimeout(120);
      }
      // без этого не открывшаяся шторка (переименовали функцию, в копии нет «шаг 1») лишь тихо
      // уменьшала бы число в итоге
      if (!открылась) (res[W] = res[W] || new Set()).add('не открылась шторка ' + k + (ошибка ? ': ' + ошибка : ''));
    }
    await page.evaluate(() => closeConfirm());
  }
  await page.evaluate(() => { closeSheet(); closeConfirm(); go('stock'); });
  await page.setViewportSize({ width: 390, height: 844 });
  const итог = `проверено ${N} элементов, ${экраны.size} экранов, ${шторки.size} шторок из ${всегоШторок}`;
  if (N < 50) return 'ПРОВЕРКА СЛЕПАЯ: ' + итог + ' — селекторы не совпали с разметкой, результат ничего не значит';
  const o = {}; for (const k in res) if (res[k].size) o[k] = [...res[k]];
  return итог + '\n' + (Object.keys(o).length ? JSON.stringify(o, null, 1) : 'НАРУШЕНИЙ НЕТ');
}
