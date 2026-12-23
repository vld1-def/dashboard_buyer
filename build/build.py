# Збирає index-new.html із index.html: міняє head, додає шар дизайну,
# підмінює каркас сторінки і точково патчить JS. Межі шукаються за вмістом,
# а не за номерами рядків — щоб правки в index.html нічого не ламали.
import os
import re
import sys

# Редизайн тепер живе на корінні сайту (index.html), а вихідник старого
# дашборда лежить поруч як index-legacy.html.
# Шляхи — від самого файлу, а не від того, звідки його запустили.
# Абсолютні працювали рівно в одній копії репозиторію; у будь-якому
# свіжому клоні збірка падала б на першому ж open().
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'index-legacy.html')
OUT = os.path.join(ROOT, 'index.html')

S = open(SRC, encoding='utf-8').read()

def sub(hay, old, new, what):
    n = hay.count(old)
    if n != 1:
        sys.exit(f'{what}: знайдено {n} збігів замість 1')
    return hay.replace(old, new)

def read(f):
    return open(f, encoding='utf-8').read().rstrip('\n')

head, css, shell, widgets, trend, settings, closehtml, closejs, sliphtml, slipjs, toastjs, creatabjs, freshjs, geomodaljs, cabhtml, cabjs, tgjs, evjs, dmhtml, dmjs, fbjs, repjs, comjs, pagejs, uqhtml, uqjs, rlhtml, rljs, pghtml, pgjs, cdjs, flhtml, fljs, aqhtml, aqjs, tmhtml, tmjs, pshtml, psjs, tdjs, cejs, ltjs, uqxjs, accjs = (read(f) for f in
    ('head.html', 'design.css', 'shell.html', 'widgets.js', 'trend.js', 'settings.html',
     'close.html', 'close.js', 'payslip.html', 'payslip.js', 'toast.js', 'creatab.js',
     'fresh.js', 'geomodal.js', 'cabinets.html', 'cabinets.js', 'tg.js', 'events.js',
     'domains.html', 'domains.js', 'fbtok.js', 'fbrep.js', 'fbcom.js', 'fbpages.js',
     'uniq.html', 'uniq.js', 'rules.html', 'rules.js', 'pages.html', 'pages.js',
     'cabdrill.js',
     'files.html', 'files.js',
     'aiask.html', 'aiask.js',
     'team.html', 'team.js',
     'posts.html', 'posts.js',
     'today.js', 'chartev.js', 'launchtpl.js', 'uqedit.js', 'acctags.js'))

# Версію Edge Function беремо просто з її коду: дублювати це число в
# двох місцях означало б, що одного дня вони розійдуться, і перевірка
# почне брехати саме тоді, коли вона потрібна.
FN_SRC = os.path.join(ROOT, 'supabase', 'functions', 'fb-sync', 'index.ts')
m = re.search(r"const FN_VERSION = '([^']+)'", open(FN_SRC, encoding='utf-8').read())
if not m:
    sys.exit('у fb-sync/index.ts немає FN_VERSION')
fbjs = sub(fbjs, "const FB_FN_WANT = '';",
           "const FB_FN_WANT = '%s';" % m.group(1), 'версія fb-sync')


def cut(marker, after=False, start=0, what=''):
    i = S.find(marker, start)
    if i < 0:
        sys.exit(f'не знайдено якір: {what or marker!r}')
    if S.find(marker, i + 1) >= 0 and what.endswith('!unique'):
        sys.exit(f'якір не унікальний: {marker!r}')
    return i + len(marker) if after else i

STYLE_OPEN   = '\n <style>\n'
STYLE_CLOSE  = '\n  </style>\n</head>\n'
BODY_TAG     = '<body class="py-6 px-4 md:px-6 font-sans antialiased text-dynamic">'
SHELL_START  = '  <div class="max-w-[1850px] mx-auto">'
TOOLBAR_OPEN = '      <div class="flex items-center gap-2 flex-wrap">'
TOOLBAR_SHUT = '</div>\n    </header>'
WEEKLY       = '<!-- Weekly Heatmap Analysis -->'
CONTENT_SHUT = '<!-- ═══════════ END REPORT BUILDER ═══════════ -->\n    </div>\n  </div>'

i_style      = cut(STYLE_OPEN)                                   # кінець старого <head>
i_css_a      = cut(STYLE_OPEN, after=True)
i_css_b      = cut(STYLE_CLOSE, start=i_css_a)
i_body_a     = cut(BODY_TAG, start=i_css_b)
i_body_b     = i_body_a + len(BODY_TAG)
i_shell_a    = cut(SHELL_START, start=i_body_b)                  # початок старого каркаса
i_tool_a     = cut(TOOLBAR_OPEN, start=i_shell_a)
i_tool_b     = cut(TOOLBAR_SHUT, start=i_tool_a)                 # </div> перед </header>
i_weekly     = cut(WEEKLY, start=i_tool_b)
i_shut       = cut(CONTENT_SHUT, start=i_weekly)

toolbar = S[i_tool_a:i_tool_b + len('</div>')]
# «+ Add Data» більше не веде на окрему сторінку Form.html — відкриває вкладку
# Campaigns у вбудованому Data Hub, не покидаючи дашборд.
# Кнопка Files. Саме в цей ряд, бо док збирається з нього (buildDock),
# і потрапити в док можна лише звідси. У сайдбар вона не годиться: по
# файл заходять між справами, як по команду, тексти чи бонуси.
toolbar = sub(toolbar,
  """    <!-- Тексти — банк заголовків/описів по гео і слотах -->""",
  """    <!-- Файли. Саме вікно й завантаження — у files.js. -->
    <button onclick="openFilesModal()" class="p-2 card rounded-xl shadow-md text-amber-300 hover:bg-gray-500/10 transition admin-only" title="Files">
      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z"/></svg>
    </button>

    <!-- Тексти — банк заголовків/описів по гео і слотах -->""",
  'файли: кнопка в доці')

toolbar = sub(toolbar,
  '<a href="Form.html" class="admin-only',
  '<a href="#/hub/dataset" data-add-data class="admin-only',
  '+ Add Data -> вкладка Campaigns')

# Вхід — у меню місяця, там йому й місце за змістом
toolbar = sub(toolbar,
  """      <div id="month-list" class="space-y-1 max-h-64 overflow-y-auto custom-scrollbar">
        <!-- Сюди JS вставить місяці -->
      </div>""",
  """      <div id="month-list" class="space-y-1 max-h-64 overflow-y-auto custom-scrollbar">
        <!-- Сюди JS вставить місяці -->
      </div>
      <button onclick="event.stopPropagation(); openMonthClose()"
              class="w-full mt-2 pt-2 text-[10px] font-black uppercase tracking-widest text-left px-2 pb-1"
              style="border-top:1px solid var(--border);color:var(--text-muted)"
              title="Freeze this month's totals">&#10003; Month close</button>""",
  'зліпок місяця: кнопка в меню місяця')

shell = shell.replace('<!--TOOLBAR-->', toolbar)

mid = S[i_weekly:i_shut + len('<!-- ═══════════ END REPORT BUILDER ═══════════ -->')]

# ── Календарі без кнопок: дата вибрана — дані вже перерахувались ───────
# Три латки на фільтри «Live Data Feed» стояли тут і зникли разом із самим
# блоком: власник прибрав його як непотрібний. Нижче те саме лікування
# лишається для Weekly Heatmap, де фільтри є й далі.

# Weekly Heatmap — та сама історія: гео вже застосовувалось саме, дати ні.
mid = sub(mid,
  """        <input type="date" id="heat-from" class="bg-transparent outline-none text-[10px] font-bold text-white uppercase">
        <span class="opacity-20 text-[9px]">/</span>
        <input type="date" id="heat-to" class="bg-transparent outline-none text-[10px] font-bold text-white uppercase">""",
  """        <input type="date" id="heat-from" onchange="applyWeeklyFilter()" class="bg-transparent outline-none text-[10px] font-bold text-white uppercase">
        <span class="opacity-20 text-[9px]">/</span>
        <input type="date" id="heat-to" onchange="applyWeeklyFilter()" class="bg-transparent outline-none text-[10px] font-bold text-white uppercase">""",
  'Heatmap: дати застосовуються самі')

mid = sub(mid,
  """
      <button onclick="applyWeeklyFilter()" class="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-1.5 rounded-xl text-[10px] font-black transition-all uppercase">Apply</button>""",
  '',
  'Heatmap: прибрали кнопку Apply')

# ── Кабінети: нова сторінка ────────────────────────────────────────────
CAB_END = '<!-- ═══════════ END REPORT BUILDER ═══════════ -->'
if mid.count(CAB_END) != 1:
    sys.exit(f'кабінети: маркер кінця знайдено {mid.count(CAB_END)} разів замість 1')
# Правила живуть у слоті праворуч на сторінці кабінетів — вставляємо
# їхню розмітку туди, а не поруч зі сторінками.
cabhtml = sub(cabhtml,
  '<div id="rules-panel" class="hidden shrink-0" style="width:452px"></div>',
  '<div id="rules-panel" class="hidden shrink-0" style="width:452px">\n'
  + rlhtml.rstrip() + '\n    </div>',
  'правила: панель на сторінці кабінетів')

# Сторінки — у своєму слоті того самого ряду, поруч із правилами.
cabhtml = sub(cabhtml,
  '<div id="pages-panel" class="hidden shrink-0" style="width:452px"></div>',
  '<div id="pages-panel" class="hidden shrink-0" style="width:452px">\n'
  + pghtml.rstrip() + '\n    </div>',
  'сторінки: панель на сторінці кабінетів')

mid = mid.replace(CAB_END, cabhtml.rstrip() + '\n\n' + dmhtml.rstrip() + '\n\n'
                  + tmhtml.rstrip() + '\n\n' + pshtml.rstrip() + '\n\n' + CAB_END)

out = []
out.append(head)                                   # новий <head>
out.append(' <style>')                             # якір STYLE_OPEN з'їдає сам тег — повертаємо
out.append(S[i_css_a:i_css_b])                     # старий CSS (компонентні стилі)
out.append(css)                                    # шар нового дизайну
out.append('  </style>\n</head>')
out.append('<body class="font-sans antialiased text-dynamic">')
out.append(S[i_body_b:i_shell_a].strip('\n'))      # helper-скрипт + #top-loader
out.append(shell)                                  # новий каркас + KPI + графіки
out.append(mid)
out.append('      </div><!-- /#dashboard-content -->')
out.append('    </div><!-- /.app-content -->')
out.append('  </div><!-- /.app-main -->')
out.append('</div><!-- /.app-shell -->')

rest = S[i_shut + len(CONTENT_SHUT):]               # модалки + увесь JS

# ─────────── точкові патчі JS ───────────
# Гео-колонка тепер займає два рядки сітки (графік + інсайти), тож підганяти
# її висоту під висоту графіка більше не можна — інакше вона щоразу
# «складається» назад до розміру верхнього рядка.
rest = sub(rest,
  """  function syncGeoHeight() {
    const chart = document.getElementById('chart-main-col');
    const side = document.getElementById('geo-sidebar-col');
    if (!chart || !side) return;""",
  """  function syncGeoHeight() {
    const chart = document.getElementById('chart-main-col');
    const side = document.getElementById('geo-sidebar-col');
    if (!chart || !side) return;
    // Новий дашборд: висоту задає сітка (гео на два рядки), інлайновий height
    // тільки заважав би — знімаємо його і виходимо.
    if (document.body.classList.contains('route-dash')) { side.style.height = ''; return; }""",
  'syncGeoHeight: no-op на дашборді')

# Док шукав цю кнопку за href="Form.html" — тепер за атрибутом.
rest = sub(rest,
  "if (el.tagName === 'A' && /Form\\.html/.test(el.getAttribute('href') || '')) {",
  "if (el.tagName === 'A' && (el.hasAttribute('data-add-data') || /Form\\.html/.test(el.getAttribute('href') || ''))) {",
  'док: пошук Add Data за data-add-data')

rest = sub(rest,
  '      try { await ff.writeFile(\'in.mp4\', new Uint8Array(await file.arrayBuffer())); }\n      catch (e) {\n        const bad = document.createElement(\'p\');\n        bad.className = \'text-[11px] font-bold text-rose-400 mt-3\';\n        bad.textContent = `${file.name}: не вдалось прочитати — ${e.message || e}`;\n        res.appendChild(bad);\n        uqDone.add(fkey); uqRenderFileList();\n        continue;\n      }\n\n      const block = document.createElement(\'div\');\n      block.className = \'mt-4\';\n      block.innerHTML = `<p class="text-[11px] font-black uppercase tracking-widest text-slate-500 mb-2">${file.name}\n        <span class="text-slate-600 normal-case tracking-normal font-bold">· ${meta.w}×${meta.h} · ${meta.dur.toFixed(1)}с</span>\n        <span class="text-slate-600 normal-case tracking-normal font-bold" id="uq-t-${fi}"></span></p>`;\n      res.appendChild(block);\n\n      for (let v = 1; v <= count && !uqStop; v++) {\n        const left = uqFiles.filter(f => !uqDone.has(f.name + \'|\' + f.size)).length;\n        const restVariants = (left - 1) * count + (count - v + 1);\n        const eta = avg() ? ` · ще ~${uqFmt(avg() * restVariants)}` : \'\';\n        setStatus(`${file.name} · варіант ${v}/${count} · у черзі ще ${Math.max(0, left - 1)} · ${uqFmt(performance.now() - runStart)} минуло${eta}`);\n        const p = uqPickParams();\n        const vStart = performance.now();\n        try {\n          await ff.exec(uqBuildArgs(p, meta, quality, stripMeta));\n          const data = await ff.readFile(\'out.mp4\');\n          const took = performance.now() - vStart;\n          times.push(took);\n          const url = URL.createObjectURL(new Blob([data.buffer], { type: \'video/mp4\' }));\n          const name = `${base}__v${v}.mp4`;\n          const row = document.createElement(\'div\');\n          row.className = \'flex items-center gap-3 bg-white/[0.03] border border-white/5 rounded-xl px-3 py-2 mb-1.5\';\n          row.innerHTML = `<span class="text-[12px] font-black text-white shrink-0">v${v}</span>\n            <span class="text-[11px] font-bold text-slate-400 flex-1 min-w-0 truncate" title="${uqDescribe(p)}">${uqDescribe(p)}</span>\n            <span class="text-[11px] font-mono text-slate-600 shrink-0">${uqFmt(took)}</span>\n            <span class="text-[11px] font-mono text-slate-500 shrink-0">${(data.length / 1048576).toFixed(1)} МБ</span>\n            <a href="${url}" download="${name}" class="shrink-0 bg-violet-600/80 hover:bg-violet-500 text-white text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-lg transition">Завантажити</a>`;\n          block.appendChild(row);\n          try { await ff.deleteFile(\'out.mp4\'); } catch (e) {}\n        } catch (e) {\n          const row = document.createElement(\'div\');\n          row.className = \'text-[11px] font-bold text-rose-400 px-3 py-2\';\n          row.textContent = `v${v}: не вдалось — ${e.message || e}`;\n          block.appendChild(row);\n        }\n        done++;\n        bar.style.width = ((done / totalNow()) * 100).toFixed(1) + \'%\';\n      }',
  '      let srcBuf;\n      try {\n        // Байти читаємо один раз: writeFile ПЕРЕДАЄ буфер у воркер і тим\n        // самим відчіплює його, тож кожній копії ffmpeg потрібен свій зріз.\n        srcBuf = await file.arrayBuffer();\n        await ff.writeFile(\'in.mp4\', new Uint8Array(srcBuf.slice(0)));\n      }\n      catch (e) {\n        const bad = document.createElement(\'p\');\n        bad.className = \'text-[11px] font-bold text-rose-400 mt-3\';\n        bad.textContent = `${file.name}: не вдалось прочитати — ${e.message || e}`;\n        res.appendChild(bad);\n        uqDone.add(fkey); uqRenderFileList();\n        continue;\n      }\n\n      const jobs = Math.min(count, uqJobCount(file.size));\n      uqFine = jobs === 1;   // дробовий прогрес має сенс лише коли кодує одна копія\n\n      const block = document.createElement(\'div\');\n      block.className = \'mt-4\';\n      block.innerHTML = `<p class="text-[11px] font-black uppercase tracking-widest text-slate-500 mb-2">${file.name}\n        <span class="text-slate-600 normal-case tracking-normal font-bold">· ${meta.w}×${meta.h} · ${meta.dur.toFixed(1)}с${jobs > 1 ? ` · ${jobs} потоки` : \'\'}</span>\n        <span class="text-slate-600 normal-case tracking-normal font-bold" id="uq-t-${fi}"></span></p>`;\n      res.appendChild(block);\n\n      // Порожні рядки під кожен варіант наперед: копії фінішують не по\n      // порядку, а список має лишитись v1…vN.\n      const slots = [];\n      for (let v = 1; v <= count; v++) {\n        const row = document.createElement(\'div\');\n        row.className = \'flex items-center gap-3 bg-white/[0.02] border border-white/5 rounded-xl px-3 py-2 mb-1.5\';\n        row.innerHTML = `<span class="text-[12px] font-black text-slate-600 shrink-0">v${v}</span>\n          <span class="text-[11px] font-bold text-slate-600 flex-1">у черзі…</span>`;\n        block.appendChild(row);\n        slots.push(row);\n      }\n\n      let nextV = 1;\n      const takeV = () => (uqStop || nextV > count) ? 0 : nextV++;\n\n      const fillRow = (v, p, took, data) => {\n        const url = URL.createObjectURL(new Blob([data.buffer], { type: \'video/mp4\' }));\n        const row = slots[v - 1];\n        row.className = \'flex items-center gap-3 bg-white/[0.03] border border-white/5 rounded-xl px-3 py-2 mb-1.5\';\n        row.innerHTML = `<span class="text-[12px] font-black text-white shrink-0">v${v}</span>\n          <span class="text-[11px] font-bold text-slate-400 flex-1 min-w-0 truncate" title="${uqDescribe(p)}">${uqDescribe(p)}</span>\n          <span class="text-[11px] font-mono text-slate-600 shrink-0">${uqFmt(took)}</span>\n          <span class="text-[11px] font-mono text-slate-500 shrink-0">${(data.length / 1048576).toFixed(1)} МБ</span>\n          <a href="${url}" download="${base}__v${v}.mp4" onclick="uqGotMark(this)" class="uq-dl shrink-0 bg-violet-600/80 hover:bg-violet-500 text-white text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-lg transition">Завантажити</a>`;\n      };\n      const failRow = (v, msg, tail) => {\n        const row = slots[v - 1];\n        row.className = \'text-[11px] font-bold text-rose-400 px-3 py-2\';\n        row.textContent = `v${v}: не вдалось — ${msg}`;\n        // Повний хвіст журналу — під наведенням і в консолі: коротке\n        // пояснення влучає не завжди, а скопіювати текст має бути звідки.\n        if (tail) row.title = tail;\n      };\n\n      // Одна копія ffmpeg тягне варіанти з черги, поки та не спорожніє.\n      const pump = async ffw => {\n        for (;;) {\n          const v = takeV();\n          if (!v) return;\n          const tag = slots[v - 1].querySelector(\'span:last-child\');\n          if (tag) tag.textContent = \'кодую…\';\n          const vStart = performance.now();\n          try {\n            // uqPickParams теж усередині try: раніше він стояв зовні, і будь-який\n            // його виняток валив увесь прогін, а в пулі ще й обривав сусідні копії\n            // посеред кодування.\n            const p = uqPickParams();\n            await ffw.exec(uqBuildArgs(p, meta, quality, stripMeta, preset));\n            const data = await ffw.readFile(\'out.mp4\');\n            const took = performance.now() - vStart;\n            times.push(took);\n            fillRow(v, p, took, data);\n            try { await ffw.deleteFile(\'out.mp4\'); } catch (e) {}\n          } catch (e) {\n            failRow(v, e.message || e, e.tail);\n            if (e.tail) console.error(\'uq: ffmpeg\\n\' + e.tail);\n          }\n          done++;\n          bar.style.width = ((done / totalNow()) * 100).toFixed(1) + \'%\';\n          const left = uqFiles.filter(f => !uqDone.has(f.name + \'|\' + f.size)).length;\n          const restVariants = (left - 1) * count + (count - done % count || 0);\n          // Копії йдуть паралельно, тож лишок часу ділимо на їх кількість.\n          const eta = avg() ? ` · ще ~${uqFmt(avg() * Math.max(0, restVariants) / jobs)}` : \'\';\n          setStatus(`${file.name} · ${Math.min(count, nextV - 1)}/${count} · у черзі ще ${Math.max(0, left - 1)} · ${uqFmt(performance.now() - runStart)} минуло${eta}`);\n        }\n      };\n\n      // Додаткові копії піднімаємо тільки якщо є що їм дати.\n      const extra = [];\n      for (let j = 1; j < jobs && !uqStop; j++) {\n        try {\n          const ffw = await uqNewFFmpeg();\n          await ffw.writeFile(\'in.mp4\', new Uint8Array(srcBuf.slice(0)));\n          extra.push(ffw);\n        } catch (e) {\n          // Не вистачило памʼяті на ще одну копію — працюємо тим, що вже є.\n          console.warn(\'uq: додаткова копія ffmpeg не піднялась\', e);\n          break;\n        }\n      }\n\n      try {\n        // pump сам ніколи не відхиляється — інакше перша ж помилка забрала б\n        // із собою копії, які саме щось кодують.\n        await Promise.all([ff, ...extra].map(w => pump(w).catch(e => {\n          console.warn(\'uq: копія ffmpeg зупинилась\', e);\n        })));\n      } finally {\n        extra.forEach(w => { try { w.terminate(); } catch (e) {} });\n      }',
  'унікалізатор: пул копій ffmpeg')

rest = sub(rest,
  "let uqDone = new Set(), uqCurrent = -1, uqQueueDirty = false;",
  "let uqDone = new Set(), uqCurrent = -1, uqQueueDirty = false;\n"
  "let uqFine = true;   // чи має сенс дробовий прогрес (одна копія ffmpeg)",
  'унікалізатор: uqFine')

# ── Унікалізатор: змінні під пул ───────────────────────────────────────
rest = sub(rest,
  """  const quality = document.getElementById('uq-quality').value;
  const stripMeta = document.getElementById('uq-meta').checked;""",
  """  const quality = document.getElementById('uq-quality').value;
  const preset = (document.getElementById('uq-preset') || {}).value || 'veryfast';
  const stripMeta = document.getElementById('uq-meta').checked;""",
  'унікалізатор: читаємо preset')

rest = sub(rest,
  """  const onProgress = ({ progress }) => {
    const p = Math.min(1, Math.max(0, progress || 0));
    bar.style.width = (((done + p) / totalNow()) * 100).toFixed(1) + '%';
  };""",
  """  // Коли копій ffmpeg кілька, їхні progress-події перемішуються і смуга
  // стрибає назад. Тоді рахуємо тільки завершені варіанти.
  const onProgress = ({ progress }) => {
    if (!uqFine) return;
    const p = Math.min(1, Math.max(0, progress || 0));
    bar.style.width = (((done + p) / totalNow()) * 100).toFixed(1) + '%';
  };""",
  'унікалізатор: прогрес під пул')

# ── Унікалізатор: варіанти одного файлу кодуються паралельно ───────────
# ffmpeg.wasm тут однопотоковий (для core-mt потрібна крос-ізоляція, а
# GitHub Pages заголовків не ставить). Зате нічого не заважає тримати
# кілька окремих копій ffmpeg — кожна у своєму воркері, кожна на своєму
# ядрі. Варіанти незалежні між собою, тож це чистий виграш у стільки
# разів, скільки копій витягне памʼять.
rest = sub(rest,
  """async function uqLoadFFmpeg(onStatus) {
  if (uqFF) return uqFF;
  onStatus('Завантажую ядро ffmpeg (~32 МБ, лише перший раз)…');
  const { FFmpeg } = await import('./vendor/ffmpeg/index.js');
  const ff = new FFmpeg();
  const cdn = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm';
  await ff.load({ coreURL: cdn + '/ffmpeg-core.js', wasmURL: cdn + '/ffmpeg-core.wasm' });
  uqFF = ff;
  return ff;
}""",
  """async function uqLoadFFmpeg(onStatus) {
  if (uqFF) return uqFF;
  onStatus('Завантажую ядро ffmpeg (~32 МБ, лише перший раз)…');
  uqFF = await uqNewFFmpeg();
  return uqFF;
}

// Окрема копія ffmpeg. Модуль і wasm беруться з кешу браузера, тож друга
// й наступні копії піднімаються помітно швидше за першу.
// ЧОМУ МИ ВЗАГАЛІ СЛУХАЄМО ЖУРНАЛ.
//
// exec() у @ffmpeg/ffmpeg 0.12 НЕ кидає виняток, коли ffmpeg завершився
// помилкою: він спокійно віддає код виходу, а ми його відкидали. Далі
// readFile('out.mp4') забирав те, що лишилось — найчастіше нуль байтів, —
// і сторінка видавала порожній файл із кнопкою «Завантажити», без жодного
// натяку, що щось пішло не так. Саме так виглядає «не унікалізує»:
// варіанти ніби є, а всередині порожньо.
//
// Код виходу каже, ЩО зламалось, але не каже ЧОМУ. Чому — лише в журналі
// самого ffmpeg, тож тримаємо його хвіст.
const UQ_LOG_KEEP = 40;

async function uqNewFFmpeg() {
  const { FFmpeg } = await import('./vendor/ffmpeg/index.js');
  const ff = new FFmpeg();
  const cdn = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm';
  await ff.load({ coreURL: cdn + '/ffmpeg-core.js', wasmURL: cdn + '/ffmpeg-core.wasm' });
  ff.__log = [];
  ff.on('log', ({ message }) => {
    ff.__log.push(String(message || ''));
    if (ff.__log.length > UQ_LOG_KEEP) ff.__log.shift();
  });
  return ff;
}

// ЧОМУ НЕ ПРОСТО «ОСТАННІЙ РЯДОК ІЗ СЛОВОМ error».
//
// Перша версія брала саме його — і щоразу витягала «Conversion failed!».
// Це ПІДСУМОК ffmpeg, останнє, що він пише перед виходом, і він не каже
// нічого: провалилось і провалилось. Справжня причина завжди вище,
// окремим рядком, і підсумок її затуляв. На живому прикладі це коштувало
// цілого кола: на екрані стояло «Conversion failed!» на кожному з пʼяти
// файлів, а в журналі поруч лежало, що ядро не прочитало обкладинку.
//
// Тому спершу шукаємо рядок, який називає ЩОСЬ конкретне, і лише коли
// такого немає — беремо останній незагальний. Хвіст журналу їде в title
// рядка й у консоль: коротке пояснення влучає не завжди, а скопіювати
// повний текст має бути звідки.
// Вважаємо беззмістовними лише ті рядки, що справді нічого не додають.
// «Error while filtering: Invalid argument» сюди НЕ входить: після
// двокрапки там стоїть причина, і викинути такий рядок означало б
// повторити ту саму ваду, тільки з іншого боку.
const UQ_VAGUE = /^(conversion failed|error opening output file|at least one output file)/i;
const UQ_REAL = /invalid|no such|not found|unknown|unsupported|decoder|matches no streams|does not contain|could not|cannot|unable|divisible|out of memory|no space/i;

function uqWhy(ffw, code, data, fix) {
  const log = ((ffw && ffw.__log) || []).map(l => String(l).trim()).filter(Boolean);
  const real = [...log].reverse().find(l => UQ_REAL.test(l) && !UQ_VAGUE.test(l));
  const last = [...log].reverse().find(l => !UQ_VAGUE.test(l));
  const size = data ? data.length : 0;
  const head = (real || last || 'ffmpeg завершився кодом ' + code).slice(0, 200);
  const err = new Error(head + (size ? '' : ' \u00b7 файл на виході порожній'));
  err.tail = log.slice(-8).join('\\n');
  return err;
}

// Скільки копій тримати одночасно. Кожна тримає в памʼяті вхідне відео
// плюс робочі буфери, тож для важких файлів звужуємо коридор — інакше
// вкладка впаде на середині черги, і це гірше за повільну чергу.
function uqJobCount(fileSize) {
  const sel = parseInt((document.getElementById('uq-jobs') || {}).value, 10) || 0;
  const cores = navigator.hardwareConcurrency || 4;
  let n = sel > 0 ? sel : Math.max(1, Math.min(3, Math.floor(cores / 2)));
  const mb = (fileSize || 0) / 1048576;
  if (mb > 150) n = 1;
  else if (mb > 60) n = Math.min(n, 2);
  return Math.max(1, Math.min(4, n));
}""",
  'унікалізатор: uqNewFFmpeg + uqJobCount')

# Шум кладемо ПІСЛЯ масштабу: якби він ішов до, swscale усереднив би сусідні
# пікселі й зерно наполовину згладилось би. allf=t+u — шум свій на кожен кадр,
# рівномірний; статичний згорнувся б у сталу текстуру і читався б як водяний знак.
rest = sub(rest,
  """  vf.push('setsar=1');
  if (p.fps) vf.push(`fps=${Math.max(15, Math.round(30 + p.fps))}`);""",
  """  if (p.noise) vf.push(`noise=alls=${p.noise}:allf=t+u`);
  vf.push('setsar=1');
  if (p.fps) vf.push(`fps=${Math.max(15, Math.round(30 + p.fps))}`);""",
  'унікалізатор: фільтр noise')

rest = sub(rest,
  "  if (p.size)   bits.push(`розмір ${p.size > 0 ? '+' : ''}${p.size}%`);",
  "  if (p.size)   bits.push(`розмір ${p.size > 0 ? '+' : ''}${p.size}%`);\n"
  "  if (p.noise)  bits.push(`зерно ${p.noise}`);",
  'унікалізатор: noise в описі')

# ── Унікалізатор: пресет кодування і паралельні потоки в UI ────────────
# Розмітка ще українська — переклад накладається в самому кінці збірки,
# тому якорі тут по вихідному тексту, а нові підписи одразу англійські.
rest = sub(rest,
  """        <div class="flex items-end">
          <label class="flex items-center gap-2 cursor-pointer pb-1.5">
            <input type="checkbox" id="uq-meta" checked class="uq-chk">""",
  """        <div>
          <label class="block text-[9px] font-black uppercase tracking-widest text-slate-500 mb-1.5"
                 title="x264 preset: faster encoding costs a slightly larger file">Encoding speed</label>
          <select id="uq-preset" class="w-full bg-black/30 border border-white/10 rounded-lg px-2 py-1.5 text-xs font-bold text-white outline-none focus:border-violet-500">
            <option value="ultrafast">Fastest</option>
            <option value="superfast" selected>Fast</option>
            <option value="veryfast">Balanced</option>
            <option value="faster">Smaller file</option>
          </select>
        </div>
        <div>
          <label class="block text-[9px] font-black uppercase tracking-widest text-slate-500 mb-1.5"
                 title="How many variants to encode at once. Each job is its own ffmpeg copy with its own memory.">Parallel</label>
          <select id="uq-jobs" class="w-full bg-black/30 border border-white/10 rounded-lg px-2 py-1.5 text-xs font-bold text-white outline-none focus:border-violet-500">
            <option value="0" selected>Auto</option>
            <option value="1">1</option>
            <option value="2">2</option>
            <option value="3">3</option>
            <option value="4">4</option>
          </select>
        </div>
        <div class="flex items-end">
          <label class="flex items-center gap-2 cursor-pointer pb-1.5">
            <input type="checkbox" id="uq-meta" checked class="uq-chk">""",
  'унікалізатор: селекти preset і parallel')

rest = sub(rest,
  '      <div class="grid grid-cols-2 md:grid-cols-4 gap-3">\n        <div>\n          <label class="block text-[9px] font-black uppercase tracking-widest text-violet-400 mb-1.5">Варіантів на файл</label>',
  '      <div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">\n        <div>\n          <label class="block text-[9px] font-black uppercase tracking-widest text-violet-400 mb-1.5">Варіантів на файл</label>',
  'унікалізатор: сітка налаштувань на 6')

# ── Унікалізатор: прибираємо зайву роботу з кожного прогону ────────────
# 1. -ss стояв ПІСЛЯ -i: це вихідний seek, ffmpeg декодує й викидає все до
#    точки обрізу. Перед -i це вхідний seek — перемотка по ключових кадрах.
# 2. scale додавався завжди, навіть коли розмір не змінюється (k = 1). Це
#    зайвий прохід swscale по кожному кадру заради того самого розміру.
# 3. звук перекодовувався в AAC щоразу, навіть коли гучність не чіпаємо.
#    Без -af його можна просто скопіювати.
rest = sub(rest,
  """function uqBuildArgs(p, meta, quality, stripMeta) {
  const vf = [], args = ['-i', 'in.mp4'];
  if (p.trim) {
    if (p.trim.head > 0) args.push('-ss', String(p.trim.head));
    const left = meta.dur - p.trim.head - p.trim.tail;
    if (left > 1) args.push('-t', String(+left.toFixed(2)));
  }""",
  """function uqBuildArgs(p, meta, quality, stripMeta, preset) {
  const vf = [], args = [];
  // -ss перед -i: перемотка по контейнеру замість декодування у смітник
  if (p.trim && p.trim.head > 0) args.push('-ss', String(p.trim.head));
  args.push('-i', 'in.mp4');
  if (p.trim) {
    const left = meta.dur - p.trim.head - p.trim.tail;
    if (left > 1) args.push('-t', String(+left.toFixed(2)));
  }""",
  'унікалізатор: -ss перед -i')

rest = sub(rest,
  """  if (meta.w && meta.h) {
    const k = 1 + (p.size || 0) / 100;
    const even = n => Math.max(2, Math.round(n * k / 2) * 2);
    vf.push(`scale=${even(meta.w)}:${even(meta.h)}`);
  }""",
  """  if (meta.w && meta.h) {
    const k = 1 + (p.size || 0) / 100;
    const even = n => Math.max(2, Math.round(n * k / 2) * 2);
    const ow = even(meta.w), oh = even(meta.h);
    // Масштаб додаємо лише коли він справді щось міняє. scale=w:h у той самий
    // розмір — це повний прохід swscale по кожному кадру задарма.
    // Після кропу чи повороту кадр уже інший, там масштаб потрібен завжди.
    if (ow !== meta.w || oh !== meta.h || p.crop || p.rotate) vf.push(`scale=${ow}:${oh}`);
  }""",
  'унікалізатор: без зайвого scale')

rest = sub(rest,
  """  args.push('-vf', vf.join(','));
  if (p.volume) args.push('-af', `volume=${p.volume}dB`);""",
  """  if (vf.length) args.push('-vf', vf.join(','));
  if (p.volume) args.push('-af', `volume=${p.volume}dB`);""",
  'унікалізатор: -vf лише коли є фільтри')

rest = sub(rest,
  """  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(quality), '-pix_fmt', 'yuv420p',
            '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', 'out.mp4');""",
  """  args.push('-c:v', 'libx264', '-preset', preset || 'veryfast',
            '-crf', String(quality), '-pix_fmt', 'yuv420p');
  /* Гучність не чіпали — доріжку можна не перекодовувати. AAC на кожному
     варіанті коштував часу рівно ні за що.

     АЛЕ НЕ ПРИ СКЛЕЙЦІ. Там звук іде через filter_complex (тиша хука
     плюс дорожка креатива), а скопіювати ВІДФІЛЬТРОВАНИЙ потік ffmpeg
     не вміє:

       Streamcopy requested for output stream fed from a complex
       filtergraph. Filtering and streamcopy cannot be used together.
       Error opening output files: Invalid argument        (код 234)

     Доти цю відмову ловив відкат «у відео немає звуку»: він перебирав
     варіант з -map 0:a?, той проходив, і на екрані все виглядало
     успішно. Насправді дорожка креатива лягала з НУЛЯ, тобто з першого
     кадру хука — звук їхав попереду картинки рівно на довжину хука.
     Прогін справжнім ffmpeg із самої сторінки показав, що так падав
     КОЖЕН склеєний варіант, у якого вимкнена «Гучність». */
  if (p.volume || concatMode) args.push('-c:a', 'aac', '-b:a', '128k');
  else args.push('-c:a', 'copy');
  args.push('-movflags', '+faststart', 'out.mp4');""",
  'унікалізатор: -c:a copy і вибір пресета')

# Чекбокс «зачистка метаданих» стає вибором із трьох станів: порожня зачистка
# сама по собі є сигнатурою «файл прогнали через конвертер», тож поруч має
# бути варіант із правдоподібними тегами різних пристроїв.
rest = sub(rest,
  """        <div class="flex items-end">
          <label class="flex items-center gap-2 cursor-pointer pb-1.5">
            <input type="checkbox" id="uq-meta" checked class="uq-chk">
            <span class="text-[10px] font-bold text-slate-300">Зачистка метаданих</span>
          </label>
        </div>""",
  """        <div>
          <label class="block text-[9px] font-black uppercase tracking-widest text-slate-500 mb-1.5"
                 title="The hidden tags inside the file: device, software, date. Pick what happens to them in the copies.">Metadata</label>
          <select id="uq-meta" class="w-full bg-black/30 border border-white/10 rounded-lg px-2 py-1.5 text-xs font-bold text-white outline-none focus:border-violet-500">
            <option value="fake" selected>Phone tags</option>
            <option value="strip">Remove all</option>
            <option value="keep">Keep original</option>
          </select>
        </div>""",
  'унікалізатор: селект метаданих')

rest = sub(rest,
  "  const stripMeta = document.getElementById('uq-meta').checked;",
  "  const metaMode = (document.getElementById('uq-meta') || {}).value || 'fake';",
  'унікалізатор: читаємо metaMode')

rest = sub(rest,
  """function uqBuildArgs(p, meta, quality, stripMeta, preset) {""",
  """// Правдоподібні теги: кожен варіант виглядає як знятий іншим пристроєм
// в інший час. Дати беремо за останні два місяці — свіжий файл із
// creation_time дворічної давності виглядав би дивніше за порожній.
/* «скажи чи взагалі ці метадані працюють». Перевірено справжнім
   ffmpeg: ключі make/model MP4 мовчки відкидав, а encoder перебивав
   своїм «Lavf…». Тому теги пишемо так, як їх пишуть самі телефони —
   ключами com.apple.quicktime.* / com.android.* (movflags
   use_metadata_tags), а слід ffmpeg глушимо bitexact. */
const UQ_DEVICES = [
  { make: 'Apple',   model: 'iPhone 15 Pro',  ios: '17.5.1' },
  { make: 'Apple',   model: 'iPhone 14',      ios: '17.6.1' },
  { make: 'Apple',   model: 'iPhone 13 mini', ios: '16.7.8' },
  { make: 'samsung', model: 'SM-S918B',       android: '14' },
  { make: 'samsung', model: 'SM-A546E',       android: '13' },
  { make: 'Xiaomi',  model: '23127PN0CG',     android: '14' },
  { make: 'Google',  model: 'Pixel 8',        android: '14' }
];

function uqFakeMeta() {
  const d = UQ_DEVICES[Math.floor(Math.random() * UQ_DEVICES.length)];
  const ago = Math.random() * 60 * 24 * 3600 * 1000;      // до 60 днів назад
  const when = new Date(Date.now() - ago).toISOString().replace(/\.\d+Z$/, 'Z');
  const tags = ['-fflags', '+bitexact', '-flags:v', '+bitexact', '-flags:a', '+bitexact',
    '-movflags', '+use_metadata_tags', '-metadata', `creation_time=${when}`];
  if (d.ios) tags.push(
    '-metadata', `com.apple.quicktime.make=${d.make}`,
    '-metadata', `com.apple.quicktime.model=${d.model}`,
    '-metadata', `com.apple.quicktime.software=${d.ios}`,
    '-metadata', `com.apple.quicktime.creationdate=${when.replace('Z', '+0000')}`,
    '-metadata:s:v:0', 'handler_name=Core Media Video',
    '-metadata:s:a:0', 'handler_name=Core Media Audio');
  else tags.push(
    '-metadata', `com.android.version=${d.android}`,
    '-metadata', `com.android.manufacturer=${d.make}`,
    '-metadata', `com.android.model=${d.model}`,
    '-metadata:s:v:0', 'handler_name=VideoHandle',
    '-metadata:s:a:0', 'handler_name=SoundHandle');
  return tags;
}

let uqNoBsf = false;
function uqBuildArgs(p, meta, quality, metaMode, preset) {""",
  'унікалізатор: uqFakeMeta')

rest = sub(rest,
  """  if (stripMeta) args.push('-map_metadata', '-1', '-map_chapters', '-1',
    '-fflags', '+bitexact', '-flags:v', '+bitexact', '-flags:a', '+bitexact',
    '-metadata:s:v:0', 'handler_name=', '-metadata:s:a:0', 'handler_name=');""",
  """  if (metaMode === 'strip') {
    args.push('-map_metadata', '-1', '-map_chapters', '-1',
      '-fflags', '+bitexact', '-flags:v', '+bitexact', '-flags:a', '+bitexact',
      '-metadata:s:v:0', 'handler_name=', '-metadata:s:a:0', 'handler_name=');
  } else if (metaMode === 'fake') {
    // Спершу прибираємо чуже, потім вписуємо своє — інакше теги джерела
    // лишились би впереміш із новими.
    args.push('-map_metadata', '-1', '-map_chapters', '-1', ...uqFakeMeta());
  }
  /* x264 вшиває в саме відео рядок «x264 - core 164 … options» — слід
     обробки, якого теги не торкаються. Вирізаємо ці SEI-блоки (кадри
     цілі). Якщо в ffmpeg.wasm цього фільтра немає — uqNoBsf, і далі
     без нього. */
  if (metaMode !== 'keep' && !uqNoBsf) args.push('-bsf:v', 'filter_units=remove_types=6');""",
  'унікалізатор: три режими метаданих')

# ── Унікалізатор: зерно і правдоподібні метадані ───────────────────────
rest = sub(rest,
  "  { key:'size',   label:'Розмір кадру', unit:'%', hint:'трохи інша роздільність на виході', min:1, max:10, step:0.5 },\n];",
  "  { key:'size',   label:'Розмір кадру', unit:'%', hint:'трохи інша роздільність на виході', min:1, max:10, step:0.5 },\n"
  "  { key:'noise',  label:'Зерно',     unit:'',   hint:'ледь помітний шум, свій на кожен кадр', min:2, max:24, step:1 },\n];",
  'унікалізатор: параметр noise')

rest = sub(rest,
  """  low:  { crop:3, rotate:0.6, color:3,  fps:1, volume:1,   trim:0.3, size:1.5 },
  mid:  { crop:5, rotate:1.2, color:5,  fps:2, volume:2,   trim:0.6, size:3 },
  high: { crop:8, rotate:2.2, color:9,  fps:4, volume:3.5, trim:1.2, size:6 },""",
  """  low:  { crop:3, rotate:0.6, color:3,  fps:1, volume:1,   trim:0.3, size:1.5, noise:4 },
  mid:  { crop:5, rotate:1.2, color:5,  fps:2, volume:2,   trim:0.6, size:3,   noise:8 },
  high: { crop:8, rotate:2.2, color:9,  fps:4, volume:3.5, trim:1.2, size:6,   noise:15 },""",
  'унікалізатор: noise у пресетах')

rest = sub(rest,
  "  if (on('size'))   p.size   = +(uqSign() * uqRand(amt('size') * 0.4, amt('size'))).toFixed(2);\n  return p;",
  "  if (on('size'))   p.size   = +(uqSign() * uqRand(amt('size') * 0.4, amt('size'))).toFixed(2);\n"
  "  if (on('noise'))  p.noise  = Math.max(1, Math.round(uqRand(amt('noise') * 0.45, amt('noise'))));\n"
  "  return p;",
  'унікалізатор: noise у pickParams')

rest = sub(rest,
  "            await ffw.exec(uqBuildArgs(p, meta, quality, stripMeta, preset));",
  "            await ffw.exec(uqBuildArgs(p, meta, quality, metaMode, preset));",
  'унікалізатор: виклик із metaMode')

# ── Унікалізатор: поворот стає опцією, замість нього зсув кадру ────────
# ЗАМІР (ffmpeg в один потік, як ядро в браузері; 15 с, 1080×1920).
# Один варіант виходив 24.1 с, і розклад по ланках такий:
#   rotate 17.8 · декод 3.3 · кодування 3.0 · колір 1.5 · звук 1.1 · кроп 0.2
# Тобто сам поворот — 74 % роботи, утричі більше за всю решту разом.
#
# А те, за чим ми ним ганялись — щоб перцептивний хеш не збігся — дає й
# зсунутий кроп разом з ледь неоднаковим масштабом: він так само зміщує
# всю сітку пікселів, тільки коштує 0 с (кроп 0.2 с, масштаб ~0). PSNR до
# оригіналу: 20.7 проти 19.1 у повороту — кадр «відʼїжджає» практично
# однаково. Поворот нікуди не дівається, це просто галочка: кому потрібен
# справжній нахил — вмикає і свідомо платить за нього часом.
rest = sub(rest,
  "  { key:'rotate', label:'Поворот',   unit:'°',  hint:'нахил кадру',                      min:0.2, max:4, step:0.1 },\n",
  "  { key:'shift',  label:'Зсув кадру',unit:'%',  hint:'зріже не по центру — зсуває сітку пікселів', min:0.5, max:6, step:0.5 },\n",
  'унікалізатор: зсув кадру замість повороту')

rest = sub(rest,
  "  { key:'noise',  label:'Зерно',     unit:'',   hint:'ледь помітний шум, свій на кожен кадр', min:2, max:24, step:1 },\n];",
  # «noise — відключай по дефолту»: зерно — найдорожчий фільтр.
  "  { key:'noise',  label:'Зерно',     unit:'',   hint:'ледь помітний шум, свій на кожен кадр', min:2, max:24, step:1, off:true },\n"
  "  { key:'rotate', label:'Поворот',   unit:'°',  hint:'нахил кадру — найсильніший прийом, але втричі довше', min:0.2, max:4, step:0.1, off:true },\n];",
  'унікалізатор: поворот останнім і виключений')

rest = sub(rest,
  """  low:  { crop:3, rotate:0.6, color:3,  fps:1, volume:1,   trim:0.3, size:1.5, noise:4 },
  mid:  { crop:5, rotate:1.2, color:5,  fps:2, volume:2,   trim:0.6, size:3,   noise:8 },
  high: { crop:8, rotate:2.2, color:9,  fps:4, volume:3.5, trim:1.2, size:6,   noise:15 },""",
  """  low:  { crop:3, shift:1,   rotate:0.6, color:3,  fps:1, volume:1,   trim:0.3, size:1.5, noise:4 },
  mid:  { crop:5, shift:2,   rotate:1.2, color:5,  fps:2, volume:2,   trim:0.6, size:3,   noise:8 },
  high: { crop:8, shift:3.5, rotate:2.2, color:9,  fps:4, volume:3.5, trim:1.2, size:6,   noise:15 },""",
  'унікалізатор: зсув у пресетах')

# Галочка читає off із самого параметра — щоб «виключений за замовчуванням»
# стояло поруч із тим, що вмикається, а не в окремому списку винятків.
rest = sub(rest,
  """        <input type="checkbox" id="uq-on-${p.key}" checked class="uq-chk">""",
  """        <input type="checkbox" id="uq-on-${p.key}" ${p.off ? '' : 'checked'} class="uq-chk">""",
  'унікалізатор: параметр може бути виключений')

# ?. — щоб перейменований або прибраний параметр не валив прогін на
# першому ж варіанті, а просто лічився вимкненим.
rest = sub(rest,
  """  const on = k => document.getElementById('uq-on-' + k).checked;
  const amt = k => parseFloat(document.getElementById('uq-v-' + k).value) || 0;""",
  """  const on = k => !!document.getElementById('uq-on-' + k)?.checked;
  const amt = k => parseFloat(document.getElementById('uq-v-' + k)?.value) || 0;""",
  'унікалізатор: зниклий параметр не валить pickParams')

rest = sub(rest,
  "  if (on('crop'))   p.crop   = +uqRand(amt('crop') * 0.4, amt('crop')).toFixed(2);\n",
  "  if (on('crop'))   p.crop   = +uqRand(amt('crop') * 0.4, amt('crop')).toFixed(2);\n"
  "  if (on('shift'))  p.shift  = { x: +(uqSign() * uqRand(amt('shift') * 0.4, amt('shift'))).toFixed(2),\n"
  "                                 y: +(uqSign() * uqRand(amt('shift') * 0.4, amt('shift'))).toFixed(2) };\n",
  'унікалізатор: зсув у pickParams')

# Сторони незалежно: однаковий коефіцієнт лишає ту саму пропорцію, а різний
# ще й ледь розтягує кадр — і робить це безкоштовно, масштаб тут ~0 с.
rest = sub(rest,
  "  if (on('size'))   p.size   = +(uqSign() * uqRand(amt('size') * 0.4, amt('size'))).toFixed(2);\n",
  "  if (on('size'))   p.size   = { x: +(uqSign() * uqRand(amt('size') * 0.4, amt('size'))).toFixed(2),\n"
  "                                 y: +(uqSign() * uqRand(amt('size') * 0.4, amt('size'))).toFixed(2) };\n",
  'унікалізатор: сторони розміру незалежно')

# Кроп тепер робить дві роботи: зрізає чорні кути після повороту і дає
# запас, у межах якого вікно можна зсунути з центру. Якщо ввімкнений лише
# зсув, запас однаково потрібен — звідси Math.max. Запас рахується як
# подвійна сума зсувів: половина йде в один бік, половина лишається в інший.
rest = sub(rest,
  """  const cropF = 1 - ((p.crop || 0) + (p.rotate ? Math.min(4, Math.abs(p.rotate) * 2) : 0)) / 100;
  if (cropF < 1) vf.push(`crop=iw*${cropF.toFixed(4)}:ih*${cropF.toFixed(4)}`);""",
  """  const sh = p.shift || { x: 0, y: 0 };
  const cropF = 1 - Math.min(90, Math.max(
    (p.crop || 0) + (p.rotate ? Math.min(4, Math.abs(p.rotate) * 2) : 0),
    (Math.abs(sh.x) + Math.abs(sh.y)) * 2)) / 100;
  if (cropF < 1) {
    const cw = `iw*${cropF.toFixed(4)}`, ch = `ih*${cropF.toFixed(4)}`;
    const off = (d, v) => v ? `${v > 0 ? '+' : '-'}${d}*${(Math.abs(v) / 100).toFixed(4)}` : '';
    vf.push(`crop=${cw}:${ch}:(iw-${cw})/2${off('iw', sh.x)}:(ih-${ch})/2${off('ih', sh.y)}`);
  }""",
  'унікалізатор: кроп зі зсувом з центру')

rest = sub(rest,
  "  if (p.size)   bits.push(`розмір ${p.size > 0 ? '+' : ''}${p.size}%`);\n",
  "  if (p.shift)  bits.push(`зсув ${p.shift.x > 0 ? '+' : ''}${p.shift.x}/${p.shift.y > 0 ? '+' : ''}${p.shift.y}%`);\n"
  "  if (p.size)   bits.push(`розмір ${p.size.x > 0 ? '+' : ''}${p.size.x}/${p.size.y > 0 ? '+' : ''}${p.size.y}%`);\n",
  'унікалізатор: зсув і розмір в описі')


# ── Дельти KPI: останній день проти попереднього ───────────────────────
# ── Стрілка біля Net Profit прибрана ──────────────────────────────────
# Вона показувала рух тотала (учора проти сьогодні) і відповідала на
# питання, якого власник не ставив: «= 23→24 що це? кароче видали цю
# штуку з карточки». Тому ні виклику, ні нової функції тут більше немає.
# Стара calculateDeltas лишається в index-legacy НЕ як код, а як якір:
# нижче по ній відрізається renderTrend. Її ніхто не викликає, і жодного
# delta-* елемента в новій розмітці немає.

# Стару розмітку модалки міняємо цілком — вона від `<div id="settings-modal"`
# до коментаря перед наступною модалкою.
_s_a = rest.index('<div id="settings-modal"')
_s_b = rest.index('<!-- ===== GEO COMPARE (cross-team) MODAL ===== -->')
rest = rest[:_s_a] + settings.rstrip() + '\n\n' + rest[_s_b:]
print('налаштування: розмітку замінено')

# Esc закриває модалку, а перемикачі показують «Saved»
rest = sub(rest,
  """function closeSettingsModal() {
  document.getElementById('settings-modal').classList.add('hidden');
}""",
  """function closeSettingsModal() {
  document.getElementById('settings-modal').classList.add('hidden');
  if (typeof setFilter === 'function') setFilter('', true);
}

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const m = document.getElementById('settings-modal');
  if (m && !m.classList.contains('hidden')) closeSettingsModal();
});

// Будь-яка зміна всередині модалки підсвічує «Saved». Збереження вже висить
// на onchange кожного поля — тут лише видимий відгук, якого не було.
document.addEventListener('change', e => {
  if (!e.target.closest || !e.target.closest('#settings-modal')) return;
  if (typeof setSaved === 'function') setSaved();
});""",
  'налаштування: Esc і відгук про збереження')

# openSettingsModal відкривався на неіснуючій тепер вкладці
rest = sub(rest,
  "  switchSettingsTab('widgets');",
  "  switchSettingsTab('general');",
  'налаштування: стартовий розділ')

# Рядки док-меню малюються кодом, тож під новий стиль їх треба привести окремо.
# Рядок із onchange не чіпаємо: там екранована лапка, і точний збіг по ній
# ламався б від найменшої різниці в екрануванні.
rest = sub(rest,
  '      <label class="flex items-center justify-between cursor-pointer group px-3 py-1.5 rounded-lg hover:bg-white/5 transition-all">\n'
  "        <span class=\"text-xs font-bold ${hidden.has(t) ? 'text-slate-500' : 'text-slate-300'} group-hover:text-white transition\">",
  '      <label class="set-row set-toggle">\n'
  "        <span class=\"set-label\" style=\"opacity:${hidden.has(t) ? '.45' : '1'}\">",
  'док-меню: рядок у новому стилі')

rest = sub(rest,
  '<p class="text-[10px] text-slate-600 italic px-3">Меню ще не зібрано</p>',
  '<p class="set-hint">Меню ще не зібрано</p>',
  'док-меню: порожній стан')

# ── Налаштування: розділи ліворуч, пошук, гуртові перемикачі ──────────
rest = sub(rest,
  "function switchSettingsTab(tab) {\n  ['widgets','offers','access'].forEach(t => {\n    document.getElementById(`spanel-${t}`).classList.toggle('hidden', t !== tab);\n    const btn = document.getElementById(`stab-${t}`);\n    if (t === tab) { btn.classList.add('active-stab'); }\n    else { btn.classList.remove('active-stab'); }\n  });\n  if (tab === 'widgets' && typeof renderDockSettings === 'function') renderDockSettings();\n}",
  'const SET_TABS = [\'general\', \'layout\', \'payouts\', \'access\', \'integrations\'];\n// Старі назви вкладок лишились у викликах ззовні — не ламаємо їх.\nconst SET_ALIAS = { widgets: \'layout\', offers: \'payouts\' };\n\nfunction switchSettingsTab(tab) {\n  tab = SET_ALIAS[tab] || tab;\n  if (!SET_TABS.includes(tab)) tab = SET_TABS[0];\n  // Ручний вибір розділу скидає пошук: інакше видимі рядки лишились би\n  // відфільтрованими й розділ виглядав би напівпорожнім.\n  const q = document.getElementById(\'set-search\');\n  if (q && q.value) setFilter(\'\', true);\n  SET_TABS.forEach(t => {\n    document.getElementById(`spanel-${t}`)?.classList.toggle(\'hidden\', t !== tab);\n    document.getElementById(`stab-${t}`)?.classList.toggle(\'active-stab\', t === tab);\n  });\n  if (tab === \'layout\') {\n    if (typeof renderDockSettings === \'function\') renderDockSettings();\n    // Списки Report Builder малюються кодом; перемальовуємо на вході,\n    // щоб розділ показував поточний стан, а не той, що був при завантаженні.\n    if (typeof rbRenderHideSettings === \'function\') rbRenderHideSettings();\n  }\n}\n\n// Пошук по всіх розділах одразу: у режимі запиту показуємо всі панелі,\n// ховаємо рядки без збігу, а потім і групи з розділами, де не лишилось нічого.\nfunction setFilter(q, clear) {\n  const input = document.getElementById(\'set-search\');\n  if (clear && input) input.value = \'\';\n  q = String(q || \'\').trim().toLowerCase();\n  // Вікно «Month close» користується тими самими стилями .set-*, і в DOM\n  // стоїть РАНІШЕ за налаштування, тож querySelector(\'.set-panes\') брав\n  // його контейнер — порожній щодо рядків. Тримаємось за id.\n  const panes = document.getElementById(\'set-panes\');\n  if (!panes) return;\n  document.querySelector(\'.set-search\')?.classList.toggle(\'has-q\', !!q);\n\n  if (!q) {\n    panes.classList.remove(\'searching\');\n    panes.querySelectorAll(\'.no-hit\').forEach(el => el.classList.remove(\'no-hit\'));\n    document.getElementById(\'set-empty\')?.classList.add(\'hidden\');\n    const active = SET_TABS.find(t => document.getElementById(`stab-${t}`)?.classList.contains(\'active-stab\'));\n    SET_TABS.forEach(t => document.getElementById(`spanel-${t}`)\n      ?.classList.toggle(\'hidden\', t !== (active || SET_TABS[0])));\n    return;\n  }\n\n  panes.classList.add(\'searching\');\n  SET_TABS.forEach(t => document.getElementById(`spanel-${t}`)?.classList.remove(\'hidden\'));\n\n  // Рядок вважається збігом і за підписом, і за ключовими словами в\n  // data-setting — там лежать українські синоніми, бо шукати їх у\n  // англійському інтерфейсі інакше неможливо.\n  let hits = 0;\n  panes.querySelectorAll(\'.set-row, .set-addrow[data-setting]\').forEach(row => {\n    const hay = ((row.dataset.setting || \'\') + \' \' + row.textContent).toLowerCase();\n    const hit = hay.includes(q);\n    row.classList.toggle(\'no-hit\', !hit);\n    if (hit) hits++;\n  });\n  panes.querySelectorAll(\'.set-group\').forEach(g => {\n    const rows = g.querySelectorAll(\'.set-row, .set-addrow[data-setting]\');\n    const any = [...rows].some(r => !r.classList.contains(\'no-hit\'));\n    // Групу без жодного рядка (як-от док-меню) лишаємо, якщо збігся заголовок.\n    const byTitle = (g.querySelector(\'.set-gtitle\')?.textContent || \'\').toLowerCase().includes(q);\n    g.classList.toggle(\'no-hit\', !(any || (rows.length === 0 && byTitle)));\n    if (!rows.length && byTitle) hits++;\n  });\n  panes.querySelectorAll(\'.set-pane\').forEach(p => {\n    const any = [...p.querySelectorAll(\'.set-group\')].some(g => !g.classList.contains(\'no-hit\'));\n    p.classList.toggle(\'no-hit\', !any);\n  });\n  document.getElementById(\'set-empty\')?.classList.toggle(\'hidden\', hits > 0);\n}\n\n// Гуртом увімкнути чи вимкнути всі перемикачі групи. Подію шлемо вручну:\n// присвоєння .checked саме по собі onchange не викликає, а саме в ньому\n// живе збереження.\nfunction setBulk(sel, on) {\n  document.querySelectorAll(`${sel} input[type="checkbox"]`).forEach(cb => {\n    if (cb.checked === on) return;\n    cb.checked = on;\n    cb.dispatchEvent(new Event(\'change\', { bubbles: true }));\n  });\n  setSaved();\n}\n\nlet _setSavedT = null;\nfunction setSaved() {\n  const el = document.getElementById(\'set-saved\');\n  if (!el) return;\n  el.classList.add(\'show\');\n  clearTimeout(_setSavedT);\n  _setSavedT = setTimeout(() => el.classList.remove(\'show\'), 1400);\n}',
  'switchSettingsTab -> нові розділи')

# Спливайки всередині доку — це власний інтерфейс, а не кнопки доку.
# Без цього «+ Add Link» у Quick Links втрачав py-2 і rounded-xl, отримував
# клас .dk і перетворювався на квадратну іконку 43×43.
rest = sub(rest,
  """    dock.querySelectorAll('button, a').forEach(el => {
      const t = el.getAttribute('title') || '';""",
  """    dock.querySelectorAll('button, a').forEach(el => {
      if (el.closest('#links-menu, #month-menu, #team-menu')) return;
      const t = el.getAttribute('title') || '';""",
  'док: не чіпати кнопки у спливайках')

# ── Net Profit: віддаємо цифри перемикачу Gross/Net ────────────────────
# Грязний профіт і спенд виносимо у window, щоб kpiNetPaint могла
# перерахувати показане число без повторного рендера всього дашборда.
rest = sub(rest,
  """  // Net Profit = виручка − спенд. Підсумковий профіт ще й без комісій та витрат.
  _kpiRevenue = totalRev;
  updateTotalProfit();""",
  """  /* Gross = виручка − спенд. Комісію агента й витрати віднімає
     перемикач Gross/Net — обидві цифри віддаємо йому сюди.

     Комісія рахувалась і раніше, але лише малювалась рядком «+ $X
     (Fees)» біля спенду й у жодну суму не входила. На 5% від шестизначного
     спенду це сотні доларів, які тихо сиділи в прибутку. */
  _kpiRevenue = totalRev;
  window._kpiGross = profit;
  window._kpiSpendVal = totalS;
  window._kpiFeesVal = tc;
  window._kpiAgents = Object.entries(agentMap)
    .filter(([, v]) => v.fee > 0)
    .map(([n, v]) => ({ name: n, fee: v.fee, pct: v.pcts.size === 1 ? [...v.pcts][0] : null }))
    .sort((a, b) => b.fee - a.fee);
  updateTotalProfit();
  if (typeof kpiNetPaint === 'function') kpiNetPaint();""",
  'Net Profit: підживлення перемикача')

# KPI daily net trend: the expense query already returns the recorded dates.
# Reject stale results when the user changes team/month while a request is pending.
rest = sub(rest,
  "async function loadExpenses() {",
  "async function loadExpenses() {\n  const _expenseTeam = currentTeam, _expenseMonth = currentMonthFilter;",
  'KPI sparklines: захист від старого запиту')
rest = sub(rest,
  "  const el = document.getElementById('kpi-expenses-line');",
  "  if (_expenseTeam !== currentTeam || _expenseMonth !== currentMonthFilter) return;\n"
  "  if (typeof kpiSparksSetExpenses === 'function') kpiSparksSetExpenses(error ? [] : (data || []));\n"
  "  const el = document.getElementById('kpi-expenses-line');",
  'KPI sparklines: витрати по днях')

# Сума витрат теж має долітати до перемикача — вона рахується окремо
# і пізніше за renderDashboard.
rest = sub(rest,
  "  _kpiExpenses = total; updateTotalProfit();",
  "  _kpiExpenses = total;\n  window._kpiExpensesVal = total;\n"
  "  // Розбивка по категоріях рахується нижче, але потрібна перемикачу\n"
  "  // вже тут: підказка Net має назвати, з чого склалась сума.\n"
  "  window._kpiExpenseCats = data.reduce((a, r) => {\n"
  "    a[r.category || 'other'] = (a[r.category || 'other'] || 0) + (Number(r.amount) || 0);\n"
  "    return a; }, {});\n  updateTotalProfit();\n"
  "  if (typeof kpiNetPaint === 'function') kpiNetPaint();",
  'Net Profit: сума витрат у перемикач')

rest = sub(rest,
  "    _kpiExpenses = 0; updateTotalProfit();",
  "    _kpiExpenses = 0;\n    window._kpiExpensesVal = 0;\n"
  "    window._kpiExpenseCats = null;\n    updateTotalProfit();\n"
  "    if (typeof kpiNetPaint === 'function') kpiNetPaint();",
  'Net Profit: нульові витрати у перемикач')

# ── Зарплатна чернетка: третя вкладка в Bonus Calculator ───────────────
rest = sub(rest,
  """      <button onclick="switchBonusTab('grid')" id="btab-grid" class="bonus-stab flex-1 py-3 text-[10px] font-black uppercase tracking-widest transition">⚙️ Bonus Grid</button>""",
  """      <button onclick="switchBonusTab('grid')" id="btab-grid" class="bonus-stab flex-1 py-3 text-[10px] font-black uppercase tracking-widest transition">⚙️ Bonus Grid</button>
      <button onclick="switchBonusTab('slip')" id="btab-slip" class="bonus-stab flex-1 py-3 text-[10px] font-black uppercase tracking-widest transition">🧾 Payout</button>""",
  'чернетка: вкладка')

# Панель кладемо перед панеллю сітки тірів
rest = sub(rest,
  """      <!-- GRID PANEL -->""",
  sliphtml.rstrip() + """

      <!-- GRID PANEL -->""",
  'чернетка: панель')

rest = sub(rest,
  "  ['calc','grid'].forEach(t => {",
  "  ['calc','grid','slip'].forEach(t => {",
  'чернетка: у перемикачі вкладок')

# Дані вкладки підтягуємо при першому відкритті — раніше, ніж тіри,
# сенсу немає: бонус рахується саме з них.
rest = sub(rest,
  """function switchBonusTab(tab) {""",
  """function switchBonusTab(tab) {
  if (tab === 'slip' && typeof psInit === 'function') setTimeout(psInit, 0);""",
  'чернетка: ініціалізація вкладки')

rest = sub(rest,
  "function fmtBonus(n) { return '$' + Math.round(n).toLocaleString(); }",
  "function fmtBonus(n) { return '$' + Math.round(n).toLocaleString(); }\n" + slipjs.rstrip(),
  'чернетка: скрипт')

# ── Тости замість alert() ─────────────────────────────────────────────
# Вантажимо якнайраніше: перехоплення window.alert має стояти до того,
# як хоч щось устигне його викликати.
_t_a = rest.index('<!-- Bonus Calculator Modal -->')
rest = rest[:_t_a] + '<script>\n' + toastjs.strip() + '\n</script>\n\n' + rest[_t_a:]

# Детектор застарілої сторінки — поруч із тостами, теж якомога раніше.
_f_a = rest.index('<!-- Bonus Calculator Modal -->')
rest = rest[:_f_a] + '<script>\n' + freshjs.strip() + '\n</script>\n\n' + rest[_f_a:]

# Три повідомлення лишались українськими ще з попередніх правок
for _ua, _en in [
  ("'Спершу виконай у Supabase:", "'Run this in Supabase first:"),
  ("'Не вдалось змінити оффер: '", "'Could not change the offer: '"),
  ("'Помилка завантаження фото: '", "'Could not upload the photo: '"),
  ('"Помилка: запис не має ID в базі. Перезавантажте сторінку."',
   '"Error: this row has no ID in the database. Reload the page."'),
  ('"Помилка бази: "', '"Database error: "'),
]:
    if rest.count(_ua) == 1:
        rest = rest.replace(_ua, _en)
    else:
        sys.exit(f'переклад alert: {_ua} знайдено {rest.count(_ua)} разів')

# ── Зліпок місяця ──────────────────────────────────────────────────────
# Розмітку кладемо перед модалкою налаштувань, скрипт — у той самий блок,
# що й решта віджетів.
_c_a = rest.index('<div id="settings-modal"')
rest = rest[:_c_a] + closehtml.rstrip() + '\n\n' + rest[_c_a:]
_c_a = rest.index('<div id="settings-modal"')

# Скрипт кладемо власним <script> поруч із розміткою: widgets.js — IIFE,
# а обробники onclick шукають ці функції в глобальній області.
rest = rest[:_c_a] + '<script>\n' + closejs.strip() + '\n</script>\n\n' + rest[_c_a:]


# Пункт палітри додано прямо у widgets.js

rest = sub(rest,
  "pEl.className = `text-[26px] font-black mt-1 ${profit >= 0 ? 'text-emerald-400' : 'text-red-500'}`;",
  "pEl.className = `kpi-value ${profit >= 0 ? 'text-emerald-400' : 'text-red-500'}`;",
  'клас Net Profit')

# Патч «клас дельт» прибрано: calculateDeltas переписана і ставить
# kpi-delta is-up/is-down сама.

# renderTable зник разом із «Live Data Feed», тож чіпляємось до сусіда.
rest = sub(rest,
  "  renderWeeklyHeatmap(data);\n}",
  "  renderWeeklyHeatmap(data);\n  renderInsightCards(data);\n}",
  'виклик інсайт-карток')

# У бейджі залишку показуємо ще й відсоток від таргету
rest = sub(rest,
  """    info.innerText = left > 0 
      ? `Left: $${Math.round(left).toLocaleString()}` 
      : "GOAL REACHED! 🚀";""",
  """    const pctLeft = target > 0 ? (left / target * 100) : 0;
    info.innerText = left > 0 
      ? `Left: $${Math.round(left).toLocaleString()} (${pctLeft.toFixed(1)}%)` 
      : "GOAL REACHED! 🚀";""",
  'відсоток у бейджі залишку')

# Карток CPL і CPA у новому дизайні немає — пишемо лише якщо елемент існує
rest = sub(rest,
  """  document.getElementById('kpi-cpl').innerText = formatCurrency(totalR > 0 ? totalS / totalR : 0);
  document.getElementById('kpi-cpa').innerText = formatCurrency(totalD > 0 ? totalS / totalD : 0);""",
  """  const elCpl = document.getElementById('kpi-cpl');
  if (elCpl) elCpl.innerText = formatCurrency(totalR > 0 ? totalS / totalR : 0);
  const elCpa = document.getElementById('kpi-cpa');
  if (elCpa) elCpa.innerText = formatCurrency(totalD > 0 ? totalS / totalD : 0);""",
  'KPI без CPL/CPA')

# Кабінети: колонки «Додано» і «Y. Spend»
rest = sub(rest,
  "  const COLS = 'grid-template-columns: minmax(130px,1.2fr) minmax(90px,1fr) minmax(80px,0.9fr) 52px 210px minmax(110px,1.3fr);';",
  "  const COLS = 'grid-template-columns: minmax(130px,1.2fr) minmax(90px,1fr) minmax(80px,0.9fr) 52px 84px 78px 210px minmax(110px,1.3fr);';",
  'ширини колонок кабінетів')

COUNT = """${[`Account <span class="opacity-50">(${
          rows.length < accRows.length ? rows.length + ' / ' + accRows.length : rows.length
        })</span>`,"""
rest = sub(rest,
  """      """ + COUNT + """'Agent','Browser','TZ','Статус','Нотатка'].map(h =>
        `<span class="text-[9px] text-slate-500 uppercase font-black tracking-widest ${h === 'TZ' ? 'text-center' : ''}">${h}</span>`).join('')}""",
  """      """ + COUNT + """'Agent','Browser','TZ','Додано','Y. Spend','Статус','Нотатка'].map(h =>
        `<span class="text-[9px] text-slate-500 uppercase font-black tracking-widest ${
          h === 'TZ' || h === 'Додано' ? 'text-center' : h === 'Y. Spend' ? 'text-right' : ''
        }"${h === 'Y. Spend' ? ' title="Учорашній спенд за нашими імпортами. Саме вчора \u2014 місяць у шапці його не змінює. Прочерк означає, що за вчора імпорту немає, а не що кабінет стояв."' : ''}>${h}</span>`).join('')}""",
  'заголовки кабінетів')

rest = sub(rest,
  """          <span class="text-[12px] font-black text-amber-300 text-center">${r.timezone === null || r.timezone === undefined ? '—' : (r.timezone > 0 ? '+' : '') + r.timezone}</span>""",
  """          <span class="text-[12px] font-black text-amber-300 text-center">${r.timezone === null || r.timezone === undefined ? '—' : (r.timezone > 0 ? '+' : '') + r.timezone}</span>
          <span class="text-[11px] font-bold text-slate-400 text-center font-mono" title="Дата додавання кабінета">${String(r.created_at || r.added_at || '').slice(0, 10) || '—'}</span>
          ${(() => { const v = yOf(r); return v == null
            ? '<span class="acc-y is-none">\u2014</span>'
            : `<span class="acc-y">$${Math.round(v).toLocaleString('en-US')}</span>`; })()}""",
  'дата додавання кабінета')

# Зріз KPI за моделлю виплат: фільтруємо на вході в renderDashboard,
# тож за ним ідуть і графік, і гео, і таблиця, і інсайти
rest = sub(rest,
  """  function renderDashboard(data) {
  if (!data || data.length === 0) {
    console.warn("⚠️ Немає даних для відображення в KPI");
    return;
  }""",
  """  function renderDashboard(data) {
  // Порожній зріз — теж результат: показуємо нулі, а не старі числа.
  // Ранній вихід лишається тільки коли даних немає взагалі.
  const _allRows = data;
  if (typeof kpiLensApply === 'function') data = kpiLensApply(data) || [];
  if (typeof kpiSparksSetRows === 'function') kpiSparksSetRows(data || []);
  if (!_allRows || _allRows.length === 0) {
    console.warn("⚠️ Немає даних для відображення в KPI");
    return;
  }""",
  'зріз KPI')

# Таска відкривається по кліку: id приходить із розмітки завжди рядком,
# а в taskData він може бути числом — строге порівняння мовчки не знаходило нічого
rest = sub(rest,
  "  const task = taskData.find(t => t.id === id);",
  "  const task = taskData.find(t => String(t.id) === String(id));",
  'пошук таски за id')

# Spend by Agency: агенції без спенда не показуємо, порожній блок ховаємо цілком
rest = sub(rest,
  "    const rows = Object.entries(agentMap).sort((a, b) => b[1].s - a[1].s);",
  "    const rows = Object.entries(agentMap).filter(([, v]) => v.s > 0).sort((a, b) => b[1].s - a[1].s);\n    document.getElementById('spend-agency-wrap')?.classList.toggle('hidden', rows.length === 0);",
  'фільтр нульових агенцій')

# Патч «перемикач вигляду графіка» прибрано: select тепер живе
# у settings.html, у розділі General.

# Доступи тімліда: сторінки Cabinets і Expenses зʼявились пізніше за це
# вікно, а список тут «заборонено за замовчуванням» — тож вони були
# приховані від тімліда назавжди, без жодного способу відкрити.
rest = sub(rest,
  """  const keys = ['kpi','chart','geo','creatives','heatmap','report','placements'];""",
  """  const keys = ['kpi','chart','geo','creatives','heatmap','report','cabinets','domains','expenses'];""",
  'доступи тімліда: ключі')

rest = sub(rest,
  """    'report':     'report-builder-section'
  };""",
  """    'report':     'report-builder-section',
    'cabinets':   'cabinets-section',
    'domains':    'domains-section',
    'expenses':   'expenses-section'
  };""",
  'доступи тімліда: мапа секцій')

# Кабінети й витрати — такі самі сторінки сайдбара, як решта, тож і
# вмикатись мусять там само. У вихідній мапі їх не було, бо обидві
# сторінки зʼявились пізніше за саме вікно налаштувань.
rest = sub(rest,
  """    'toggle-report': 'report-builder-section',
  };""",
  """    'toggle-report': 'report-builder-section',
    'toggle-cabinets': 'cabinets-section',
    'toggle-domains': 'domains-section',
    'toggle-expenses': 'expenses-section',
    'toggle-posts': 'posts-section',
    'toggle-team': 'team-section'
  };""",
  'видимість: кабінети, витрати й Team')

# Тімліду сторінку Team не вимикаємо НІКОЛИ: вона в нього одна, і разом
# із нею зникло б усе меню. Налаштування — це вибір адміна для себе, а
# не вимикач чужого доступу. Стоїть ПІСЛЯ циклу, який розвішує hidden.
rest = sub(rest,
  """  const settings = {};""",
  """  if (document.body.classList.contains('is-lead-only'))
    document.getElementById('team-section')?.classList.remove('hidden');

  const settings = {};""",
  'видимість: Team тімліду не вимикається')

# Перемикачі віджетів одразу оновлюють і меню сайдбара
# Перший запуск: питаємо назву команди до того, як підуть запити за
# даними. Інакше перший десяток запитів пішов би з порожньою назвою.
rest = sub(rest,
  """  const authed = await checkSiteAuth();
  if (!authed) return;""",
  """  const authed = await checkSiteAuth();
  if (!authed) return;

  // Кеш у браузері міг лишитись від іншого акаунта — зняти його треба
  // ДО того, як питати назву команди, інакше питати буде нічого:
  // selected_team уже лежить, тільки чужий.
  if (typeof cacheGuard === 'function') await cacheGuard();

  // У нового користувача ще немає жодного рядка, а отже й назви команди.
  // Питаємо один раз, до першого запиту за даними.
  if (typeof teamFirstRun === 'function') {
    const picked = await teamFirstRun();
    if (picked) currentTeam = picked;
  }

  /* ═══ ДАНІ СТАРТУЮТЬ ТУТ, А НЕ ПІСЛЯ РОЛІ ═══

     Команда вже відома — отже найважчий запит можна відправити
     ЗАРАЗ, паралельно з роллю й доступами. Доти він чекав, поки
     доїдуть роль, свій рядок, імена й налаштування доступів: чотири
     кругосвітки, від яких він не залежить ніяк.

     Promise.resolve навколо білдера не прикраса: supabase-js шле
     запит лише коли в нього попросять результат (це thenable), тож
     без обгортки рядок нічого б не відправив. */
  if (typeof sb !== 'undefined') {
    /* Сторінками: одним запитом база віддає щонайбільше 1000 рядків. */
    window.dailyReady = sbAllRows(() => sb.from('daily_stats').select('*')
      .eq('team_name', currentTeam).order('date', { ascending: false })
      .order('id', { ascending: true }));
    if (typeof refreshPayoutsFromSQL === 'function') window.payoutsReady = refreshPayoutsFromSQL();
  }

  // Роль і вкладки за роллю — після того, як відома команда: звідти
  // читається role_access.
  if (typeof roleBoot === 'function') await roleBoot();""",
  'перший запуск: гачок')

# Чому асистента не видно — питаємо базу, а не здогадуємось. Після
# завантаження, щоб було з чим порівнювати.
rest = sub(rest,
  "  // 5. Визначаємо доступні місяці для меню\n  const months = getAvailableMonths(rawData);",
  """  // Асистент є, а його рядків у даних немає — скажемо, чому саме.
  if (typeof assistantCheck === 'function') assistantCheck();

  // 5. Визначаємо доступні місяці для меню
  const months = getAvailableMonths(rawData);""",
  'перевірка: чому асистента не видно')

# ── ЧУЖІ РЯДКИ ЖИВУТЬ ТІЛЬКИ В REPORT BUILDER ──
# RLS віддає баєру рядки його асистента, і я дав їм розійтись по всьому
# дашборду: KPI, графіки, хітмап, креативи, гео, закриття місяця — усе
# почало рахувати разом із чужим спендом. Це не те, що потрібно: злиття
# має сенс рівно там, де подають звіт, і де є вимір «Buyer», щоб
# розділити назад.
#
# Тому набір ділиться надвоє одразу після завантаження: rawDataAll —
# усе, що віддала база (для Report Builder), rawData — лише своє (для
# решти). Хто мій, вирішує window.isMyRow із widgets.js.
rest = sub(rest,
  "  rawData = stats || [];\n"
  "  console.log(`✅ Отримано записів: ${rawData.length}`);",
  """  // Повний набір (своє + асистента) — для Report Builder.
  window.rawDataAll = stats || [];
  // Звужений (лише своє) — для решти дашборда. Див. isMyRow у widgets.js.
  rawData = (typeof onlyMine === 'function') ? onlyMine(window.rawDataAll) : window.rawDataAll;
  window.rawData = rawData;
  console.log(`✅ Отримано записів: ${window.rawDataAll.length}`
    + (window.rawDataAll.length !== rawData.length
       ? ` (своїх ${rawData.length}, решта — лише в Report Builder)` : ''));""",
  'дані: свої окремо від асистентських')

rest = sub(rest,
  "  creativesRawData = crData || [];\n"
  "  window.creativesRawData = creativesRawData;",
  """  window.creativesRawDataAll = crData || [];
  creativesRawData = (typeof onlyMine === 'function')
    ? onlyMine(window.creativesRawDataAll) : window.creativesRawDataAll;
  window.creativesRawData = creativesRawData;""",
  'креативи: свої окремо від асистентських')

# Report Builder — єдине місце, якому потрібен повний набір.
rest = sub(rest,
  "  const src = needCr ? rbCrRows() : (rawData||[]);",
  "  const src = needCr ? rbCrRows() : (window.rawDataAll || rawData || []);",
  'Report Builder рахує по повному набору')

rest = sub(rest,
  "    const src = RB_CR_ONLY.has(f.k) ? rbCrRows() : (rawData||[]);",
  "    const src = RB_CR_ONLY.has(f.k) ? rbCrRows() : (window.rawDataAll || rawData || []);",
  'списки фільтрів Report Builder — по повному набору')

rest = sub(rest,
  "  const src = window.creativesRawData || [];",
  "  const src = window.creativesRawDataAll || window.creativesRawData || [];",
  'креативи Report Builder — по повному набору')

# Видалення дня/усього чистить обидва набори: інакше рядок зникав з
# дашборда, але лишався у звіті.
rest = sub(rest,
  "    rawData = rawData.filter(d => d.date !== date);\n    applyGlobalFilter();",
  """    rawData = rawData.filter(d => d.date !== date);
    window.rawData = rawData;
    window.rawDataAll = (window.rawDataAll || []).filter(d => d.date !== date);
    applyGlobalFilter();""",
  'видалення дня: чистимо й повний набір')

rest = sub(rest,
  "    creativesRawData = creativesRawData.filter(d => d.date !== date);\n"
  "    window.creativesRawData = creativesRawData;",
  """    creativesRawData = creativesRawData.filter(d => d.date !== date);
    window.creativesRawData = creativesRawData;
    window.creativesRawDataAll = (window.creativesRawDataAll || []).filter(d => d.date !== date);""",
  'видалення дня креативів: чистимо й повний набір')

rest = sub(rest,
  "    rawData = [];\n    applyGlobalFilter();",
  "    rawData = [];\n    window.rawData = rawData;\n    window.rawDataAll = [];\n    applyGlobalFilter();",
  'видалення всього: чистимо й повний набір')

rest = sub(rest,
  "    creativesRawData = [];\n    window.creativesRawData = [];",
  "    creativesRawData = [];\n    window.creativesRawData = [];\n    window.creativesRawDataAll = [];",
  'видалення всіх креативів: чистимо й повний набір')

# ── РОЗРІЗ ЗВІТУ ПО ЛЮДЯХ ──
# У Report Builder рядки баєра та його асистента лягають в один звіт —
# це й треба за замовчуванням: звіт подають один, і скільки в тебе
# асистентів, нікого не обходить. Решта дашборда чужого не бачить
# (див. блок вище).
#
# Чого бракувало — можливості РОЗДІЛИТИ, коли треба подивитись, хто
# скільки зробив. Додаємо вимір і фільтр «Buyer» по created_by.
rest = sub(rest,
  "  { key:'creative',  label:'Creative' },\n];",
  """  { key:'creative',  label:'Creative' },
  /* Хто залив рядок. Зʼявляється у списку лише тоді, коли ділити є на
     кого (див. rbVisDims): поки асистента немає, це вимір з одним
     значенням, тобто зайвий рядок у шапці й нічого більше. */
  { key:'buyer',     label:'Buyer' },
];""",
  'Report Builder: вимір Buyer')

rest = sub(rest,
  "  if(dim==='creative') return String(r.cid||'').trim() || '—';",
  """  if(dim==='creative') return String(r.cid||'').trim() || '—';
  // Імена беремо з whoName (заповнює roleBoot). Немає імені — показуємо
  // початок uuid, а не порожнє: рядок усе одно чийсь.
  if(dim==='buyer'){
    const u=String(r.created_by||'');
    if(!u) return '—';
    return (window.whoName && window.whoName[u]) || u.slice(0,8);
  }""",
  'Report Builder: значення виміру Buyer')

rest = sub(rest,
  "  { k:'crea',  label:'All creatives' },\n];",
  """  { k:'crea',  label:'All creatives' },
  { k:'buyer', label:'All buyers' },
];""",
  'Report Builder: фільтр Buyer')

rest = sub(rest,
  "  crea:  r => String(r.cid||'').trim(),\n};",
  """  crea:  r => String(r.cid||'').trim(),
  buyer: r => String(r.created_by||''),
};""",
  'Report Builder: відбір по Buyer')

# Вимір і фільтр ховаються, поки ділити нема на кого: один автор — це
# не розріз, а зайвий пункт у двох меню.
rest = sub(rest,
  "const rbVisDims = () => RB_DIMS.filter(d=>!rbDimsOff.has(d.key));\n"
  "const rbVisFilters = () => RB_FILTERS.filter(f=>!rbFiltOff.has(f.k));",
  """/* «Buyer» має сенс лише в того, у кого є асистент. whoName тримає
   себе плюс своїх асистентів (політика team_members_read_mine), тож
   один запис означає «ділити нема на кого». Ховаємо вимір і фільтр
   разом: інакше можна було б відфільтрувати по людині, не маючи змоги
   побачити розріз. */
const rbSolo = () => Object.keys(window.whoName || {}).length < 2;
const rbVisDims = () => RB_DIMS.filter(d=>!rbDimsOff.has(d.key) && !(d.key==='buyer' && rbSolo()));
const rbVisFilters = () => RB_FILTERS.filter(f=>!rbFiltOff.has(f.k) && !(f.k==='buyer' && rbSolo()));""",
  'Report Builder: Buyer лише коли є асистент')

# Витрати йдуть за місяцем дашборда, а власного перемикача більше не
# мають — отже, при зміні місяця панель треба перемалювати звідси.
# Інакше в ній лишаються числа попереднього місяця під новим підписом.
rest = sub(rest,
  "  if (typeof rbRender === 'function') rbRender();\n  if (typeof renderCreativeSidebar === 'function') {",
  """  if (typeof rbRender === 'function') rbRender();
  // Витрати фільтруються тим самим місяцем, свого перемикача в них немає.
  // Смикаємо лише коли панель відкрита: інакше це запит у базу на кожне
  // перемикання місяця.
  if (typeof expLoad === 'function'
      && !document.getElementById('expenses-section')?.classList.contains('route-off')) {
    expLoad();
  }
  if (typeof renderCreativeSidebar === 'function') {""",
  'витрати за місяцем дашборда')

rest = sub(rest,
  "  localStorage.setItem('dashboard_visibility', JSON.stringify(settings));\n  applyTeamLeadSections();\n}",
  "  localStorage.setItem('dashboard_visibility', JSON.stringify(settings));\n  applyTeamLeadSections();\n  if (typeof syncNavVisibility === 'function') syncNavVisibility();\n}",
  'меню за налаштуваннями віджетів')

# Жорсткий дефолт «Makeberry» був безпечний, поки баєр був один. Тепер
# кожен новий користувач потрапляв би в чужу назву команди.
rest = sub(rest,
  'let currentTeam = localStorage.getItem(\'selected_team\') || "Makeberry";',
  "let currentTeam = localStorage.getItem('selected_team') || '';",
  'дефолт команди: без Makeberry')

rest = sub(rest,
  """    // Завжди маємо дефолтну команду, якщо база порожня
    let teams = ["Makeberry"]; """,
  """    // Список будується з власних даних. Якщо їх ще немає, показуємо
    // рівно те, що людина щойно назвала, — і нічого чужого.
    let teams = currentTeam ? [currentTeam] : [];""",
  'список команд: без Makeberry')

# Підсвітка перемикача Daily/Geo — під нову акцентну барву
rest = rest.replace("'bg-blue-600', 'text-white'", "'bg-violet-600', 'text-white'")

# Ряд графіків знову двочастинний (cashflow | geo) — col-span 3↔4 як в оригіналі

# Лінійний renderTrend замінюємо на стовпчиковий Cashflow Overview
a = rest.index('function renderTrend(data) {')
b = rest.index('  function calculateDeltas(data) {')
rest = rest[:a] + trend + '\n\n' + rest[b:]

# ── Модалка гео: вкладка Costs ────────────────────────────────────────
# «Geo Breakdown», яким користуються насправді, — це модалка з кліку по
# гео в Geo Performance, а не однойменна сторінка. Вкладку з цінами
# треба саме тут, поруч із Funnels / Offers / Devices / ...
# Вікно ширше: два графіки по 30 днів у 1024 px тісні, точки злипаються.
rest = sub(rest,
  """  <div class="card w-full max-w-5xl rounded-[2rem] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col border border-white/10 bg-[#0f172a]/95 backdrop-blur-xl">""",
  """  <div class="card w-full max-w-[1500px] rounded-[2rem] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col border border-white/10 bg-[#0f172a]/95 backdrop-blur-xl">""",
  'модалка гео: ширше вікно')

# Money стоїть ПЕРШОЮ вкладкою: вікно відкривається одразу на графіках.
# Називається Money, а не Costs, бо в ній тепер і профіт — а він не витрата.
# Активний клас теж переїжджає з Funnels на неї.
rest = sub(rest,
  """<button onclick="switchGeoTab('funnels')" id="geo-tab-funnels" class="geo-tab-btn active-geo-tab px-4 py-2 rounded-t-xl text-[10px] font-black uppercase tracking-widest transition-all">Funnels</button>""",
  """<button onclick="switchGeoTab('costs')" id="geo-tab-costs" class="geo-tab-btn active-geo-tab px-4 py-2 rounded-t-xl text-[10px] font-black uppercase tracking-widest transition-all">Money</button>
      <button onclick="switchGeoTab('funnels')" id="geo-tab-funnels" class="geo-tab-btn px-4 py-2 rounded-t-xl text-[10px] font-black uppercase tracking-widest transition-all">Funnels</button>""",
  'модалка гео: кнопка вкладки')

rest = sub(rest,
  """      <!-- Creatives tab -->
      <div id="geo-panel-creatives" class="hidden">
        <div id="geo-creative-list" class="space-y-2"></div>
      </div>""",
  """      <!-- Creatives tab -->
      <div id="geo-panel-creatives" class="hidden">
        <div id="geo-creative-list" class="space-y-2"></div>
      </div>
      <!-- Costs tab -->
      <div id="geo-panel-costs">
        <div id="geo-cost-list" class="grid grid-cols-1 lg:grid-cols-2 gap-4"></div>
      </div>""",
  'модалка гео: панель вкладки')

# Малюємо при переході на вкладку, а не при відкритті модалки: чотири
# полотна в прихованій панелі мають нульову ширину і лишились би порожні.
rest = sub(rest,
  """function switchGeoTab(tab) {
  ['funnels','offers','landings','devices','placements','creatives'].forEach(t => {""",
  """function switchGeoTab(tab) {
  if (tab === 'costs' && typeof renderGeoCostTab === 'function')
    setTimeout(() => renderGeoCostTab(window.__geoModalGeo || ''), 0);
  ['funnels','offers','landings','devices','placements','creatives','costs'].forEach(t => {""",
  'модалка гео: перемикач')

# Яке саме гео відкрито, доти ніде не зберігалось
rest = sub(rest,
  """  title.innerText = `${geo.toUpperCase()} Details`;""",
  """  title.innerText = `${geo.toUpperCase()} Details`;
  window.__geoModalGeo = geo;""",
  'модалка гео: запам\'ятати гео')

# Панель Funnels була видимою в розмітці, бо саме вона відкривалась першою.
rest = sub(rest,
  """      <!-- Funnels tab -->
      <div id="geo-panel-funnels">""",
  """      <!-- Funnels tab -->
      <div id="geo-panel-funnels" class="hidden">""",
  'модалка гео: Funnels ховаємо за замовчуванням')

# Порядок навмисне: спершу показати модалку, потім перемкнути вкладку.
# Полотна в display:none мають нульову ширину, і графіки вийшли б порожні.
rest = sub(rest,
  """  // Show modal on funnels tab
  switchGeoTab('funnels');
  modal.classList.remove('hidden');""",
  """  // Show modal on the costs tab
  modal.classList.remove('hidden');
  switchGeoTab('costs');""",
  'модалка гео: відкривається на Costs')

rest = sub(rest,
  '// ===== Feature 5: DB Logs =====',
  geomodaljs.strip() + '\n\n' + creatabjs.strip() + '\n\n// ===== Feature 5: DB Logs =====',
  'модалка гео: скрипт')

# ── Report Builder: рядок Total у <tfoot>, щоб липнув до низу ──────────
# У <tbody> він просто їхав за останнім рядком і при довгому списку зникав
# за краєм. У <tfoot> його тримає position:sticky (CSS у design.css).
RB_TOTAL_OLD = """      `<tr class="bg-white/[0.03]">
        <td class="p-3 text-[10px] font-black uppercase text-cyan-400 border-t-2 border-cyan-500/30">Total</td>
        ${cols.map(c=>`<td class="p-3 text-xs font-black text-right text-white border-t-2 border-cyan-500/30">${c.fmt(rbValOf(total,c))}</td>`).join('')}
      </tr></tbody>`;"""
RB_TOTAL_NEW = """      `</tbody><tfoot><tr class="rb-total">
        <td class="p-3 text-[10px] font-black uppercase text-cyan-400 border-t-2 border-cyan-500/30">Total</td>
        ${cols.map(c=>`<td class="p-3 text-xs font-black text-right text-white border-t-2 border-cyan-500/30">${c.fmt(rbValOf(total,c))}</td>`).join('')}
      </tr></tfoot>`;"""

rest = sub(rest,
  "        </tr>`;\n      }).join('')+\n" + RB_TOTAL_OLD,
  "        </tr>`;\n      }).join('')+\n" + RB_TOTAL_NEW,
  'Report Builder: Total у tfoot (дерево)')

rest = sub(rest,
  "      </tr>`;}).join('')+\n" + RB_TOTAL_OLD,
  "      </tr>`;}).join('')+\n" + RB_TOTAL_NEW,
  'Report Builder: Total у tfoot (список)')

rest = sub(rest,
  """    `<tr class="bg-white/[0.03]">
      <td class="p-2.5 text-[10px] font-black uppercase text-cyan-400 border-t-2 border-cyan-500/30">Total</td>""",
  """    `</tbody><tfoot><tr class="rb-total">
      <td class="p-2.5 text-[10px] font-black uppercase text-cyan-400 border-t-2 border-cyan-500/30">Total</td>""",
  'Report Builder: Total у tfoot (півот, початок)')

rest = sub(rest,
  "    </tr></tbody>`;\n}",
  "    </tr></tfoot>`;\n}",
  'Report Builder: Total у tfoot (півот, кінець)')

# ── Унікалізатор: два шляхи до порожнього файлу ────────────────────────
#
# Обидва починаються з uqProbe. Вона читає розміри й тривалість через
# <video> і МОВЧКИ віддає нулі на всьому, чого браузер не декодує — HEVC
# з айфона найперше. Про це попереджає коментар у самому uqBuildArgs, але
# самі аргументи на цей випадок нічого не робили.
#
# 1. meta.w/h == 0 → масштаб не додається зовсім. А кроп і поворот уже
#    стоять, тож після crop=iw*0.9561 сторона виходить яка завгодно, і
#    libx264 із yuv420p відмовляється кодувати непарну. Вихід порожній,
#    за секунду, без жодного слова.
#
# 2. meta.dur == 0 → трим ставить -ss, а -t не ставить (left виходить
#    відʼємним). Перемотка в порожнечу дає той самий порожній файл.
#
# Лікуємо обидва в самих аргументах, бо там є iw/ih — справжні розміри
# з самого потоку, на які проба не впливає взагалі.

rest = sub(rest,
  "  if (p.trim && p.trim.head > 0) args.push('-ss', String(p.trim.head));",
  "  // Трим — лише коли тривалість справді відома. Інакше -ss б'є навмання\n"
  "  // і може перемотати за кінець: файл на виході порожній, і швидко.\n"
  "  const durOK = Number.isFinite(meta.dur) && meta.dur > 0;\n"
  "  if (durOK && p.trim && p.trim.head > 0) args.push('-ss', String(p.trim.head));",
  'унікалізатор: трим лише при відомій тривалості')

rest = sub(rest,
  "  if (p.trim) {\n    const left = meta.dur - p.trim.head - p.trim.tail;",
  "  if (durOK && p.trim) {\n    const left = meta.dur - p.trim.head - p.trim.tail;",
  'унікалізатор: -t теж лише при відомій тривалості')

rest = sub(rest,
  "  if (p.noise) vf.push(`noise=alls=${p.noise}:allf=t+u`);",
  "  // ОСТАННІЙ ЗАПОБІЖНИК ПРО ПАРНІСТЬ СТОРІН.\n"
  "  //\n"
  "  // Вище масштаб додається з чисел проби, а проба вміє мовчки віддати\n"
  "  // нулі. Тоді кроп і поворот лишають сторону якою завгодно, а\n"
  "  // libx264 з yuv420p непарну не кодує — і весь варіант гине порожнім\n"
  "  // файлом. iw/ih беруться з самого потоку, тож цей рядок працює й там,\n"
  "  // де проба не спрацювала.\n"
  "  if (!meta.w || !meta.h) vf.push('scale=trunc(iw/2)*2:trunc(ih/2)*2');\n"
  "  if (p.noise) vf.push(`noise=alls=${p.noise}:allf=t+u`);",
  'унікалізатор: парні сторони навіть без проби')

# ── Унікалізатор: заміна першого кадру ─────────────────────────────────
import cover as _cov

rest = sub(rest,
  """      <!-- Параметри -->
      <div id="uq-params" class="grid grid-cols-1 md:grid-cols-2 gap-2"></div>""",
  _cov.COVER_HTML + """      <!-- Параметри -->
      <div id="uq-params" class="grid grid-cols-1 md:grid-cols-2 gap-2"></div>""",
  'обкладинка: розмітка')

rest = sub(rest,
  "const uqRand = (a, b) => a + Math.random() * (b - a);",
  _cov.COVER_JS + "const uqRand = (a, b) => a + Math.random() * (b - a);",
  'обкладинка: стан і хендлери')

# Другий вхід оголошуємо одразу після першого: якщо -i cover стане ПІСЛЯ
# -t, той -t прочитається як опція цього входу, а не вихідного файлу.
rest = sub(rest,
  """  args.push('-i', 'in.mp4');
  if (durOK && p.trim) {""",
  """  args.push('-i', 'in.mp4');
  if (cover) args.push('-i', 'cover.' + cover.ext);
  if (durOK && p.trim) {""",
  'обкладинка: другий вхід')

rest = sub(rest,
  "function uqBuildArgs(p, meta, quality, metaMode, preset) {",
  "function uqBuildArgs(p, meta, quality, metaMode, preset, cover) {",
  'обкладинка: аргумент')

rest = sub(rest,
  """  if (vf.length) args.push('-vf', vf.join(','));
  if (p.volume) args.push('-af', `volume=${p.volume}dB`);""",
  """  // Обкладинка лягає ПІСЛЯ всього ланцюжка — щоб на неї не потрапили зерно
  // й кольорові зсуви: перший кадр має бути рівно тією картинкою, яку дали.
  //
  // scale2ref бере розмір із самого відео, а не з проби. Проба (uqProbe)
  // читає розміри через <video>, і вона мовчки повертає нулі на всьому,
  // чого браузер не декодує — HEVC з айфона, наприклад. Прив'язка до неї
  // означала б, що обкладинка іноді просто зникає без жодного слова.
  //
  // force_original_aspect_ratio=increase + центрування: картинка гарантовано
  // не менша за кадр, а зайве overlay просто зрізає. Так у кадрі не буває
  // чорних полів, хоч би яких пропорцій була картинка.
  // eof_action=repeat: у картинки один кадр, без цього вона зникла б одразу.
  if (cover) {
    // -ss перед -i перемотує, але НЕ обнуляє часові мітки: у фільтр кадри
    // заходять із t, що починається з величини перемотки, а не з нуля.
    // Тому поріг рахуємо від неї, інакше умова хибна з першого ж кадру.
    const coverFrom = (p.trim && p.trim.head > 0) ? p.trim.head : 0;
    const coverTill = (coverFrom + cover.dur).toFixed(3);
    args.push('-filter_complex',
      `[0:v]${vf.join(',')}[vf];` +
      `[1:v][vf]scale2ref=w=iw:h=ih:force_original_aspect_ratio=increase[c][v];` +
      `[c]setsar=1[cc];` +
      `[v][cc]overlay=(W-w)/2:(H-h)/2:eof_action=repeat:enable='lt(t,${coverTill})'[vout]`,
      '-map', '[vout]', '-map', '0:a?');
  } else if (vf.length) {
    args.push('-vf', vf.join(','));
  }
  if (p.volume) args.push('-af', `volume=${p.volume}dB`);""",
  'обкладинка: накладання в тому ж проході')

# Запис картинки у файлову систему кожної копії ffmpeg
rest = sub(rest,
  """        srcBuf = await file.arrayBuffer();
        await ff.writeFile('in.mp4', new Uint8Array(srcBuf.slice(0)));""",
  """        srcBuf = await file.arrayBuffer();
        await ff.writeFile('in.mp4', new Uint8Array(srcBuf.slice(0)));
        /* Нормалізований хук — на ФАЙЛ, не на прогін: кадр у кожного
           свій. Скидаємо ДО запису, інакше в копію поїде cover_n.mp4
           від попереднього файлу, а сирого хука в ній не буде зовсім —
           і нормалізувати стане нічого. Саме через це хук «не
           приводився» на другому файлі черги й на повторному запуску. */
        if (uqCover) uqCover.norm = null;
        await uqWriteCover(ff);""",
  'обкладинка: запис у першу копію')

rest = sub(rest,
  """          const ffw = await uqNewFFmpeg();
          await ffw.writeFile('in.mp4', new Uint8Array(srcBuf.slice(0)));""",
  """          const ffw = await uqNewFFmpeg();
          await ffw.writeFile('in.mp4', new Uint8Array(srcBuf.slice(0)));
          await uqWriteCover(ffw);""",
  'обкладинка: запис у додаткові копії')

rest = sub(rest,
  "  const metaMode = (document.getElementById('uq-meta') || {}).value || 'fake';",
  "  const metaMode = (document.getElementById('uq-meta') || {}).value || 'fake';\n"
  "  // Знімок налаштувань обкладинки на весь прогін: якщо її поміняти\n"
  "  // посеред черги, половина варіантів вийшла б з іншим кадром.\n"
  "  const coverArg = uqCover ? { ext: uqCover.ext, dur: uqCoverDur() } : null;",
  'обкладинка: знімок на прогін')

rest = sub(rest,
  "            await ffw.exec(uqBuildArgs(p, meta, quality, metaMode, preset));",
  "            if (ffw.__log) ffw.__log.length = 0;\n"
  "            const code = await ffw.exec(uqBuildArgs(p, meta, quality, metaMode, preset, coverArg));\n"
  "            // Порожній файл — це не результат. Нижня межа груба навмисно:\n"
  "            // валідний mp4 навіть на секунду важить кілограми цього.\n"
  "            let data = null;\n"
  "            try { data = await ffw.readFile('out.mp4'); } catch (e) {}\n"
  "            if (code !== 0 || !data || data.length < 1024)\n"
  "              throw uqWhy(ffw, code, data);",
  'обкладинка: передаємо у виклик + код виходу й розмір')

# Стара пара «exec; readFile» більше не потрібна: readFile тепер усередині
# перевірки вище, і другий виклик забрав би файл, якого вже немає.
rest = sub(rest,
  "            const data = await ffw.readFile('out.mp4');\n            const took",
  "            const took",
  'унікалізатор: readFile лише один раз')

# ═══════════ COVER FRAME ПРИЙМАЄ Й ВІДЕО ═══════════
#
# Cover frame дотепер була СТАТИЧНА КАРТИНКА, накладена поверх перших
# десятих секунди: вона міняла прев'ю й не чіпала тривалість. Просили
# інше — друге ВІДЕО, приклеєне до нашого:
#
#   HOLD      скільки взяти з ПОЧАТКУ cover наперед
#   галочка   додати ВЕСЬ РЕШТУ cover у кінець
#
# Тобто cover розрізається в точці HOLD, і дві половинки разом дають
# рівно його повну тривалість — сума не залежить від HOLD:
#
#   cover 30с, HOLD 5с,  наше 60с  →   5 + 60 + 25 = 1:30
#   cover 30с, HOLD 12с, наше 60с  →  12 + 60 + 18 = 1:30
#
# Картинка лишається як була: той самий контрол, та сама поведінка.
# Тип вибирає сам файл, а не окремий перемикач — два контроли під одну
# думку означали б, що колись увімкнуть обидва.

rest = sub(rest,
  'id="uq-cover" accept="image/*"',
  'id="uq-cover" accept="image/*,video/*"',
  'cover: приймає й відео')

rest = sub(rest,
  """          <label class="text-[9px] font-black uppercase tracking-widest text-slate-500"
                 title="How long the cover stays on screen. 0.1s is about three frames.">Hold</label>""",
  """          <label class="text-[9px] font-black uppercase tracking-widest text-slate-500"
                 id="uq-cover-hold-l"
                 title="Картинка: скільки вона тримається в кадрі. Відео: скільки взяти з його початку наперед.">Hold</label>""",
  'cover: підпис Hold отримує id')

# Галочка «залишок у кінець» — тільно для відео, тому прихована до вибору.
rest = sub(rest,
  """          <button onclick="uqCoverClear()" id="uq-cover-clear"
            class="hidden text-[9px] font-black uppercase tracking-widest text-slate-500 hover:text-rose-400 transition">Remove</button>""",
  """          <!-- ШМАТОК ХУКА. Цікаве в хуку рідко з першої секунди: буває,
               що воно з 10-ї по 12-ту. Два поля задають, ЩО саме взяти з
               файлу, а HOLD уже ділить цей шматок на голову й хвіст.
               Порожньо — весь файл, як і було. -->
          <label id="uq-cover-cut-l" class="hidden items-center gap-1.5"
                 title="Який шматок хука взяти: від і до, у секундах від початку файлу. Порожньо — весь файл.">
            <span class="text-[9px] font-black uppercase tracking-widest text-slate-400">шматок</span>
            <input type="number" id="uq-cover-from" min="0" step="0.1" placeholder="від"
              class="w-14 bg-black/30 border border-white/10 rounded-lg px-1.5 py-1 text-xs font-bold text-white outline-none focus:border-violet-500">
            <span class="text-[10px] font-bold text-slate-500">–</span>
            <input type="number" id="uq-cover-to" min="0" step="0.1" placeholder="до"
              class="w-14 bg-black/30 border border-white/10 rounded-lg px-1.5 py-1 text-xs font-bold text-white outline-none focus:border-violet-500">
          </label>
          <!-- ЗВУК ХУКА. Знято — на його секундах тиша (так було завжди).
               Поставлено — лишається його власна доріжка. -->
          <label id="uq-cover-snd-l" class="hidden items-center gap-1.5 cursor-pointer"
                 title="Залишити звук самого хука. Знято — на його секундах тиша.">
            <input type="checkbox" id="uq-cover-snd" class="uq-chk">
            <span class="text-[9px] font-black uppercase tracking-widest text-slate-400">звук хука</span>
          </label>
          <label id="uq-cover-tail-l" class="hidden items-center gap-1.5 cursor-pointer"
                 title="Cover довший за HOLD — решту приклеїти в кінець нашого відео">
            <input type="checkbox" id="uq-cover-tail" class="uq-chk">
            <span class="text-[9px] font-black uppercase tracking-widest text-slate-400">+ хвіст у кінець</span>
          </label>
          <button onclick="uqCoverClear()" id="uq-cover-clear"
            class="hidden text-[9px] font-black uppercase tracking-widest text-slate-500 hover:text-rose-400 transition">Remove</button>""",
  'cover: галочка хвоста')

# ── вибір файлу: відео йде своїм шляхом, картинка — як була ──
rest = sub(rest,
  """  const f = e.target.files && e.target.files[0];
  uqCoverClear(true);
  if (!f) return;
  let buf;
  try {
    buf = await uqCoverToPng(f);""",
  """  const f = e.target.files && e.target.files[0];
  uqCoverClear(true);
  if (!f) return;

  /* ВІДЕО — ІНША ІСТОРІЯ, НІЖ КАРТИНКА.

     Картинка накладається поверх перших десятих секунди й тривалості
     не міняє. Відео приклеюється: HOLD секунд спереду, решта — у
     кінець, якщо стоїть галочка. Тому тут розвилка, а не спільний
     шлях: перетворювати відео в PNG (uqCoverToPng) означало б узяти з
     нього один кадр і тихо викинути решту. */
  if (/^video\//.test(f.type || '') || /\.(mp4|mov|webm|m4v|avi|mkv)$/i.test(f.name)) {
    try {
      const m = await uqProbe(f);
      const ext = (f.name.match(/\.([a-z0-9]+)$/i) || [, 'mp4'])[1].toLowerCase();
      uqCover = { kind: 'video', data: new Uint8Array(await f.arrayBuffer()), ext,
                  url: URL.createObjectURL(f), name: f.name,
                  srcDur: m.dur, w: m.w, h: m.h };
      const hold = document.getElementById('uq-cover-dur');
      if (hold) {
        // Для відео межа — його власна тривалість, і крок грубіший:
        // сотими частками секунди хук не міряють.
        hold.max = m.dur.toFixed(2); hold.step = '0.1';
        if (parseFloat(hold.value) < 0.5 || parseFloat(hold.value) > m.dur)
          hold.value = Math.min(3, m.dur).toFixed(1);
      }
      document.getElementById('uq-cover-hold-l')?.setAttribute('title',
        'Скільки взяти з ПОЧАТКУ цього відео наперед. Решта піде в кінець, якщо поставити галочку.');
      /* Межі шматка — рівно тривалість файлу: більше взяти нізвідки.
         Самі поля лишаємо порожніми: порожньо означає «весь файл». */
      ['uq-cover-from', 'uq-cover-to'].forEach(id => {
        const el = document.getElementById(id);
        if (el) { el.max = m.dur.toFixed(2); el.value = ''; }
      });
      ['uq-cover-tail-l', 'uq-cover-cut-l', 'uq-cover-snd-l'].forEach(id => {
        const el = document.getElementById(id);
        if (el) { el.classList.remove('hidden'); el.classList.add('flex'); }
      });
      const prevV = document.getElementById('uq-cover-prev');
      if (prevV) {
        prevV.className = 'text-[11px] font-bold text-violet-300 flex-1 min-w-0 truncate';
        prevV.textContent = `відео · ${m.w}×${m.h} · ${m.dur.toFixed(1)}с`;
      }
      document.getElementById('uq-cover-clear')?.classList.remove('hidden');
    } catch (err) {
      uqCover = null;
      const bad = document.getElementById('uq-cover-prev');
      if (bad) {
        bad.className = 'text-[11px] font-bold text-rose-400 flex-1 min-w-0';
        bad.textContent = 'це відео не читається браузером — спробуй mp4';
      }
      const i = document.getElementById('uq-cover'); if (i) i.value = '';
    }
    return;
  }

  let buf;
  try {
    buf = await uqCoverToPng(f);""",
  'cover: гілка для відео')

# Прибирання має знімати й те, що показали лише для відео.
rest = sub(rest,
  """  document.getElementById('uq-cover-clear')?.classList.add('hidden');
  if (!keepInput) { const i = document.getElementById('uq-cover'); if (i) i.value = ''; }""",
  """  document.getElementById('uq-cover-clear')?.classList.add('hidden');
  ['uq-cover-cut-l', 'uq-cover-snd-l'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
  });
  ['uq-cover-from', 'uq-cover-to'].forEach(id => {
    const el = document.getElementById(id); if (el) el.value = '';
  });
  const sn = document.getElementById('uq-cover-snd'); if (sn) sn.checked = false;
  const tl = document.getElementById('uq-cover-tail-l');
  if (tl) { tl.classList.add('hidden'); tl.classList.remove('flex'); }
  const hold = document.getElementById('uq-cover-dur');
  if (hold) { hold.max = '3'; hold.step = '0.02'; }
  if (!keepInput) { const i = document.getElementById('uq-cover'); if (i) i.value = ''; }""",
  'cover: прибирання знімає й відео-частину')

# ── HOLD: для відео межа інша ──
rest = sub(rest,
  """function uqCoverDur() {
  const v = parseFloat((document.getElementById('uq-cover-dur') || {}).value);
  return Math.min(3, Math.max(0.04, v || 0.1));
}""",
  """function uqCoverDur() {
  const v = parseFloat((document.getElementById('uq-cover-dur') || {}).value);
  // Картинка: до 3с, бо довше в кадрі вона вже не хук, а пауза.
  // Відео: до його власної тривалості — більше взяти просто нізвідки.
  if (uqCover && uqCover.kind === 'video') {
    // Межа — довжина вибраного шматка: з нього й ріжемо голову.
    const span = uqCoverCut().span || uqCover.srcDur;
    return Math.min(span, Math.max(0, isNaN(v) ? 0 : v));
  }
  return Math.min(3, Math.max(0.04, v || 0.1));
}

/* ЯКИЙ ШМАТОК ХУКА БЕРЕМО.

   Цікаве в хуку рідко лежить із першої секунди: буває, що воно з 10-ї
   по 12-ту. Два поля задають саме це — а HOLD далі ділить уже цей
   шматок на голову й хвіст, бо ділити весь файл, з якого потрібні дві
   секунди, немає сенсу.

   Порожньо, перевернуто (до <= від) або за межами файлу — беремо все:
   мовчки нічого не ріжемо, бо «нуль секунд хука» виглядало б як
   поломка, а не як вибір. */
function uqCoverCut() {
  const dur = (uqCover && uqCover.srcDur) || 0;
  const g = id => parseFloat((document.getElementById(id) || {}).value);
  let from = g('uq-cover-from'), to = g('uq-cover-to');
  from = isNaN(from) ? 0 : Math.max(0, Math.min(from, dur));
  to = isNaN(to) ? dur : Math.max(0, Math.min(to, dur));
  if (!(to - from >= 0.05)) { from = 0; to = dur; }
  return { from: +from.toFixed(3), to: +to.toFixed(3), span: +(to - from).toFixed(3) };
}

/* Що саме приклеїмо: голова, хвіст, обидва — чи нічого.

   Менше за 0.05с — це не сегмент, а артефакт округлення: ffmpeg на
   такому trim дає нуль кадрів, і concat падає на порожньому вході. */
function uqCoverPlan() {
  if (!uqCover || uqCover.kind !== 'video') return null;
  const cut = uqCoverCut();
  const head = uqCoverDur();
  const tailOn = !!(document.getElementById('uq-cover-tail') || {}).checked;
  const tail = tailOn ? +(cut.span - head).toFixed(3) : 0;
  /* from — звідки в ФАЙЛІ починається голова. Без нього граф різав би
     завжди з нуля, і вибір шматка нічого б не означав. */
  const plan = { from: cut.from,
                 head: head >= 0.05 ? +head.toFixed(3) : 0,
                 tail: tail >= 0.05 ? tail : 0 };
  return (plan.head || plan.tail) ? plan : null;
}"""
  ,
  'cover: uqCoverPlan')

# ── сам граф склейки ──
rest = sub(rest,
  """  if (cover) {""",
  """  /* ВІДЕО-COVER: СКЛЕЙКА, А НЕ НАКЛАДКА.

     Картинка нижче малюється поверх кадру й тривалості не міняє.
     Відео треба приставити — а для concat усі сегменти мусять мати
     однакову роздільність, SAR і частоту кадрів, інакше фільтр просто
     відмовиться їх зводити.

     ТРИ РІШЕННЯ, ЯКІ ТУТ НЕ ОЧЕВИДНІ:

     1. Звук cover не йде — на його секундах тиша з anullsrc. Так
        просили, і так простіше: зводити два різні рівні означало б, що
        хук перебиває звук самого креатива.

     2. Cover проходить через ТІ САМІ фільтри унікалізації. Якби він
        клеївся байт-у-байт, перші секунди ВСІХ варіантів стали б
        ідентичними — ми власноруч робили б шматок, однаковий у всіх
        креативів, тобто перекреслювали сенс усього вікна.

     3. Інші пропорції обрізаються по центру під кадр креатива
        (increase + crop), а не вписуються зі смугами: чорні смуги у
        фіді читаються як зламане відео.

     Обріз нашого відео (p.trim) робиться ТУТ, у графі, а не вхідними
     -ss/-t: ті різали б уже склеєний результат, тобто й cover заодно. */
  if (cover && cover.kind === 'video' && cover.plan) {
    const pl = cover.plan;
    const R = p.fps ? Math.max(15, Math.round(30 + p.fps)) : 30;
    const W = meta.w || 1080, H = meta.h || 1920;
    // vf уже містить і масштаб, і setsar, і fps — беремо його як є для
    // нашого відео, а cover приводимо до того самого кадру окремо.
    const fit = `scale=${W}:${H}:force_original_aspect_ratio=increase,`
              + `crop=${W}:${H},setsar=1,fps=${R}`;
    // Фільтри унікалізації без масштабу: для cover розмір задає fit.
    const uniq = vf.filter(x => !/^scale=|^setsar=|^fps=/.test(x));
    const u = uniq.length ? uniq.join(',') + ',' : '';

    /* Межі в ФАЙЛІ хука: голова [h0,h1], хвіст [h1,t1]. Коли шматок не
       вибраний, from = 0 — і це рівно ті числа, що були тут раніше. */
    const h0 = pl.from || 0;
    const h1 = +(h0 + pl.head).toFixed(3);
    const t1 = +(h1 + pl.tail).toFixed(3);

    const fc = [];
    const two = pl.head > 0 && pl.tail > 0;
    if (two) fc.push('[1:v]split=2[c1][c2]');
    if (pl.head > 0)
      fc.push(`${two ? '[c1]' : '[1:v]'}trim=${h0}:${h1},setpts=PTS-STARTPTS,${u}${fit}[cv1]`);
    if (pl.tail > 0)
      fc.push(`${two ? '[c2]' : '[1:v]'}trim=${h1}:${t1},`
            + `setpts=PTS-STARTPTS,${u}${fit}[cv2]`);
    fc.push(`[0:v]${vf.join(',')},fps=${R}[mv]`);

    const vSeg = [];
    if (pl.head > 0) vSeg.push('[cv1]');
    vSeg.push('[mv]');
    if (pl.tail > 0) vSeg.push('[cv2]');
    fc.push(`${vSeg.join('')}concat=n=${vSeg.length}:v=1:a=0[vout]`);

    /* Звук. Якщо в нашому відео дорожки немає, графа для звуку теж
       немає — інакше ffmpeg падає на мітці [0:a], якої не існує.
       Дізнатись це наперед із браузера надійно не виходить, тому
       прапорець ставить сам прогін після першої відмови. */
    if (!cover.noAudio) {
      const af = 'aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo';
      /* ЗВУК ХУКА.

         Знято — на його секундах тиша з anullsrc, як було завжди.
         Поставлено — беремо доріжку самого хука, тобто [1:a], і ріжемо
         її ТИМИ Ж межами, що й картинку: це один файл, і звук мусить
         збігатися з тим, що видно.

         Коли звук хука беремо, третій вхід не потрібен зовсім — і його
         НЕМАЄ: зайвий вхід зсунув би номери, а [2:a] у графі вже
         означало б не те. */
      const aSrc = cover.snd ? '[1:a]' : '[2:a]';
      const aCut = (a, b) => cover.snd
        ? `atrim=${a}:${b}` : `atrim=0:${+(b - a).toFixed(3)}`;
      if (two) fc.push(`${aSrc}asplit=2[s1][s2]`);
      if (pl.head > 0)
        fc.push(`${two ? '[s1]' : aSrc}${aCut(h0, h1)},asetpts=PTS-STARTPTS,${af}[sa1]`);
      if (pl.tail > 0)
        fc.push(`${two ? '[s2]' : aSrc}${aCut(h1, t1)},asetpts=PTS-STARTPTS,${af}[sa2]`);
      fc.push(`[0:a]${p.volume ? `volume=${p.volume}dB,` : ''}${af}[ma]`);
      const aSeg = [];
      if (pl.head > 0) aSeg.push('[sa1]');
      aSeg.push('[ma]');
      if (pl.tail > 0) aSeg.push('[sa2]');
      fc.push(`${aSeg.join('')}concat=n=${aSeg.length}:v=0:a=1[aout]`);
      // anullsrc дописуємо ТРЕТІМ входом — порядок мусить збігатися з
      // мітками [2:a] вище.
      if (!cover.snd)
        args.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100');
    }
    args.push('-filter_complex', fc.join(';'), '-map', '[vout]');
    args.push('-map', cover.noAudio ? '0:a?' : '[aout]');
  } else if (cover) {""",
  'cover: граф склейки для відео')

# -t ЯК ВИХІДНИЙ ПАРАМЕТР ОБРІЗАВ БИ ВЖЕ СКЛЕЄНЕ.
# Він стоїть після обох -i, тобто стосується виходу: на склейці це
# означало б 90-секундне відео, обрізане до 55, і хвіст cover просто
# зникав би. У режимі склейки і -ss, і -t ставимо ПЕРЕД -i in.mp4 —
# обидва мусять стосуватись лише нашого відео.
rest = sub(rest,
  """  if (durOK && p.trim && p.trim.head > 0) args.push('-ss', String(p.trim.head));
  args.push('-i', 'in.mp4');
  if (cover) args.push('-i', 'cover.' + cover.ext);
  if (durOK && p.trim) {
    const left = meta.dur - p.trim.head - p.trim.tail;
    if (left > 1) args.push('-t', String(+left.toFixed(2)));
  }""",
  """  const concatMode = !!(cover && cover.kind === 'video' && cover.plan);
  const trimLeft = (durOK && p.trim) ? meta.dur - p.trim.head - p.trim.tail : 0;
  if (durOK && p.trim && p.trim.head > 0) args.push('-ss', String(p.trim.head));
  if (concatMode && trimLeft > 1) args.push('-t', String(+trimLeft.toFixed(2)));
  args.push('-i', 'in.mp4');
  if (cover) args.push('-i', 'cover.' + cover.ext);
  if (!concatMode && trimLeft > 1) args.push('-t', String(+trimLeft.toFixed(2)));""",
  'cover: -t обмежує вхід, а не вихід')

# -af поруч із -filter_complex ffmpeg не приймає зовсім, а гучність у
# склейці вже вписана в граф ([0:a]volume=…).
rest = sub(rest,
  "  if (p.volume) args.push('-af', `volume=${p.volume}dB`);",
  "  if (p.volume && !concatMode) args.push('-af', `volume=${p.volume}dB`);",
  'cover: без -af у склейці')

# ── те, що передається в uqBuildArgs ──
rest = sub(rest,
  """  const coverArg = uqCover ? { ext: uqCover.ext, dur: uqCoverDur() } : null;""",
  """  /* План склейки знімаємо ОДИН раз на весь запуск. Якби поля читались
     на кожному варіанті, зміна HOLD посеред черги дала б половину
     файлів з одним початком, половину з іншим — і розібрати потім, де
     який, уже неможливо. */
  const coverArg = uqCover
    ? { ext: uqCover.ext, dur: uqCoverDur(), kind: uqCover.kind || 'image',
        plan: uqCoverPlan(), noAudio: false }
    : null;""",
  'cover: coverArg із планом')

# ── відмова через відсутній звук: один раз на прогін ──
rest = sub(rest,
  """            const code = await ffw.exec(uqBuildArgs(p, meta, quality, metaMode, preset, coverArg));""",
  """            let code = await ffw.exec(uqBuildArgs(p, meta, quality, metaMode, preset, coverArg));
            /* «matches no streams» при склейці означає рівно одне: у
               цьому відео немає звукової дорожки, а ми просили її
               зводити. Це не причина завалити файл — перебираємо без
               звуку й запам'ятовуємо, щоб не повторювати спробу на
               кожному варіанті. */
            /* Відкат спрацьовує лише на СВОЇЙ відмові. Доти умова була
               «код не нуль» — і він тихо підбирав будь-яку поломку
               склейки, віддаючи варіант зі зсунутим звуком замість
               чесної помилки. */
            if (code !== 0 && coverArg && coverArg.plan && !coverArg.noAudio
                && /matches no streams|Cannot find a matching stream|does not contain any stream/i
                     .test(((ffw.__log || []).join(' ')))) {
              coverArg.noAudio = true;
              code = await ffw.exec(uqBuildArgs(p, meta, quality, metaMode, preset, coverArg));
            }""",
  'cover: відкат без звуку')

# ── у підписі варіанта видно, що приклеєно ──
rest = sub(rest,
  """function uqDescribe(p) {
  const bits = [];""",
  """function uqDescribe(p, plan) {
  const bits = [];
  if (plan) bits.push('cover ' + [plan.head ? '+' + plan.head + 'с спереду' : '',
                                 plan.tail ? '+' + plan.tail + 'с у кінець' : '']
                                .filter(Boolean).join(' / '));""",
  'cover: підпис варіанта')

rest = rest.replace('uqDescribe(p)}">${uqDescribe(p)}',
                    'uqDescribe(p, coverArg && coverArg.plan)}">${uqDescribe(p, coverArg && coverArg.plan)}')

# ── ХУК ПРИВОДИМО ДО КАДРУ КРЕАТИВА ОКРЕМИМ ПРОГОНОМ ───────────────────
#
# Симптом був такий: «Failed to inject frame into filter network: Invalid
# argument · файл на виході порожній». Це не про аргументи — це buffersrc
# відмовляється прийняти кадр, параметри якого не ті, з якими збирали
# граф. Таке дає відео, де роздільність або SAR міняються ПОСЕРЕД файлу —
# звичайна річ для хука, зібраного з двох шматків чи знятого з екрана. На
# простому -vf ffmpeg такий файл переживає: граф один і його можна
# перебудувати на ходу. У filter_complex із concat перебудова неможлива,
# тому прогін падає цілком і віддає нуль байт.
#
# Лікується не в графі: відмова стається ДО фільтрів, на вході. Тому хук
# спершу проганяємо окремо — один вхід, простий -vf, перебудова
# дозволена — і в склейку віддаємо файл із незмінним кадром. Коштує це
# одне коротке кодування на ФАЙЛ (хук короткий), а не на варіант.
#
# Якщо й нормалізація не вдалась — склеюємо як є: сирий шлях і далі
# працює для нормальних файлів, і забирати його через аварійний випадок
# немає за що. Але кажемо про це рядком, а не мовчимо.
rest = sub(rest,
  """async function uqWriteCover(ffw) {
  if (!uqCover) return;
  await ffw.writeFile('cover.' + uqCover.ext, uqCover.data.slice(0));
}""",
  """async function uqWriteCover(ffw) {
  if (!uqCover) return;
  // Нормалізований хук заміщає сирий: саме його чекає граф склейки.
  if (uqCover.norm) { await ffw.writeFile(UQ_COVER_N, uqCover.norm.slice(0)); return; }
  await ffw.writeFile('cover.' + uqCover.ext, uqCover.data.slice(0));
}

const UQ_COVER_N = 'cover_n.mp4';

/* Хук → кадр креатива: той самий розмір, SAR, fps і pix_fmt, без звуку
   (на секундах хука все одно тиша з anullsrc, тож дорожку хука ми не
   декодуємо взагалі — одна поверхня відмови менше).

   Фільтрів унікалізації тут НЕМА навмисно: вони лишаються в графі
   склейки, бо мусять бути різними в кожному варіанті. Інакше перші
   секунди всіх копій стали б байт-у-байт однакові, тобто ми власноруч
   зробили б спільний шматок у всіх креативів. */
async function uqNormCover(ff, meta) {
  if (!uqCover || uqCover.kind !== 'video') return null;
  const W = meta.w || 1080, H = meta.h || 1920;
  const code = await ff.exec(['-i', 'cover.' + uqCover.ext, '-an',
    '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,`
         + `crop=${W}:${H},setsar=1,fps=30,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
    '-movflags', '+faststart', UQ_COVER_N]);
  if (code !== 0) return null;
  let data = null;
  try { data = await ff.readFile(UQ_COVER_N); } catch (e) { return null; }
  return (data && data.length > 1024) ? data : null;
}""",
  'хук: нормалізація окремим прогоном')

# Вхід склейки — нормалізований файл, якщо він є.
rest = sub(rest,
  "  if (cover) args.push('-i', 'cover.' + cover.ext);",
  "  if (cover) args.push('-i', cover.file || ('cover.' + cover.ext));",
  'хук: вхід склейки')

rest = sub(rest,
  """    ? { ext: uqCover.ext, dur: uqCoverDur(), kind: uqCover.kind || 'image',
        plan: uqCoverPlan(), noAudio: false }""",
  """    ? { ext: uqCover.ext, dur: uqCoverDur(), kind: uqCover.kind || 'image',
        plan: uqCoverPlan(), noAudio: false, file: null,
        snd: !!(document.getElementById('uq-cover-snd') || {}).checked }""",
  'хук: coverArg.file')

# Нормалізація — на файл, бо кадр креатива в кожного свій. Ставимо ПІСЛЯ
# читання байтів: раніше meta ще немає, а без неї нема під що приводити.
rest = sub(rest,
  """      const jobs = Math.min(count, uqJobCount(file.size));""",
  """      /* Хук під кадр ЦЬОГО креатива: meta в кожного файлу своя, тож
         нормалізуємо на кожен файл, а не раз на прогін. */
      if (coverArg && coverArg.plan) {
        setStatus(`${file.name} · готую хук під кадр креатива…`);
        try { uqCover.norm = await uqNormCover(ff, meta); }
        catch (e) { console.warn('uq: хук не нормалізувався', e); }
        coverArg.file = uqCover.norm ? UQ_COVER_N : null;
        if (uqCover.norm) await uqWriteCover(ff);
        else {
          /* ХУК НЕ ПРИВІВСЯ — РОБИМО БЕЗ ХУКА.

             Доти тут було «склеюю як є», тобто ми робили рівно те, що
             й падає: віддавали в concat файл, у якого параметри кадру
             міняються. Наслідок — нуль байт і те саме повідомлення
             вдруге, тільки вже без шансу зрозуміти, де поломка.

             Варіанти без хука — це робочі файли плюс чесний рядок про
             хук. Нічого — це нічого. */
          coverArg.plan = null;
          coverArg.kind = 'image';   // далі по коду це вже «не склейка»
          const warn = document.createElement('p');
          warn.className = 'text-[11px] font-bold text-amber-400 mt-3';
          warn.textContent = `${file.name}: хук не вдалось привести до кадру креатива `
            + `(ffmpeg не прочитав або не перекодував цей файл) — його НЕ приклеєно, `
            + `він накладений поверх перших ${coverArg.dur}с, тривалість варіанта та сама. `
            + `Хочеш саме приклеювання — перекодуй хук у постійний розмір.`;
          res.appendChild(warn);
        }
      }

      const jobs = Math.min(count, uqJobCount(file.size));""",
  'хук: нормалізація на кожен файл')

# ── ТЕ САМЕ, АЛЕ З САМИМ ВІДЕО ──────────────────────────────────────
#
# Нормалізація хука закрила половину випадків. Друга половина — коли
# кадр міняється посеред НАШОГО відео: буває в записів з екрана, у
# файлів, зібраних із двох шматків, і в усього, що пережило кілька
# перекодувань. Унікалізація без хука такий файл переживає (простий
# -vf, граф один і його можна перебудувати на ходу), а склейка — ні.
#
# Перекодувати все відео заздалегідь означало б платити повним
# кодуванням за кожен файл, щоб урятувати рідкісний. Тому робимо це
# ЛИШЕ ПІСЛЯ ВІДМОВИ і лише раз на файл: перший варіант, що впав саме
# на цьому, перекодовує відео в постійний кадр, решта вже беруть
# готове. Так звичайний файл не платить нічого, а зламаний усе одно
# доходить до кінця.
rest = sub(rest,
  """async function uqNormCover(ff, meta) {""",
  """/* Наше відео → постійний кадр. Відрізняється від хука двома речами:
   беремо звук (він нам потрібен) і тримаємо тривалість — обрізання
   робить уже основний прохід, тут лише вирівнюємо параметри. */
async function uqNormMain(ff, meta) {
  const W = meta.w || 1080, H = meta.h || 1920;
  const code = await ff.exec(['-i', 'in.mp4',
    '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,`
         + `crop=${W}:${H},setsar=1,fps=30,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
    /* Звук теж вирівнюємо: якщо параметри міняються в ДОРОЖЦІ, граф
       падає так само, і відмова виглядає однаково. */
    '-c:a', 'aac', '-ar', '44100', '-ac', '2', '-b:a', '192k',
    '-movflags', '+faststart', UQ_MAIN_N]);
  if (code !== 0) return null;
  let data = null;
  try { data = await ff.readFile(UQ_MAIN_N); } catch (e) { return null; }
  return (data && data.length > 1024) ? data : null;
}

async function uqNormCover(ff, meta) {""",
  'хук: нормалізація самого відео')

rest = sub(rest,
  "const UQ_COVER_N = 'cover_n.mp4';",
  "const UQ_COVER_N = 'cover_n.mp4';\n"
  "const UQ_MAIN_N = 'in_n.mp4';\n"
  "/* Яким файлом зайти в основний прохід. Міняється лише після\n"
  "   відмови склейки — див. uqNormMain. */\n"
  "let uqMainName = 'in.mp4';",
  'хук: назва основного входу')

rest = sub(rest,
  "  args.push('-i', 'in.mp4');",
  "  args.push('-i', uqMainName);",
  'хук: основний вхід через змінну')

# Скидаємо на кожен файл: нормалізоване відео попереднього файлу для
# наступного — чуже, і зайти в нього означало б видати не те відео.
rest = sub(rest,
  """      if (coverArg && coverArg.plan) {
        setStatus(`${file.name} · готую хук під кадр креатива…`);""",
  """      uqMainName = 'in.mp4';
      const mainFix = { p: null, data: null };
      if (coverArg && coverArg.plan) {
        setStatus(`${file.name} · готую хук під кадр креатива…`);""",
  'хук: скидання основного входу на кожен файл')

# Повтор після відмови: перекодувати відео й зайти ще раз.
rest = sub(rest,
  """            let data = null;
            try { data = await ffw.readFile('out.mp4'); } catch (e) {}
            if (code !== 0 || !data || data.length < 1024)
              throw uqWhy(ffw, code, data);""",
  """            let data = null;
            try { data = await ffw.readFile('out.mp4'); } catch (e) {}
            /* Кадр міняється посеред НАШОГО відео. У графі це не
               лагодиться — відмова стається до фільтрів. Перекодовуємо
               відео в постійний кадр (раз на файл) і заходимо ще раз.
               Проміс спільний: друга копія чекає ту саму роботу, а не
               починає другу. */
            if ((code !== 0 || !data || data.length < 1024)
                && coverArg && coverArg.plan
                && /inject frame into filter network/i.test(((ffw.__log || []).join(' ')))) {
              setStatus(`${file.name} · відео з непостійним кадром — перекодовую і пробую ще раз…`);
              mainFix.p = mainFix.p || uqNormMain(ffw, meta);
              try { mainFix.data = await mainFix.p; } catch (e) { mainFix.data = null; }
              if (mainFix.data) {
                mainFix.tried = true;
                uqMainName = UQ_MAIN_N;
                if (!ffw.__normMain) {
                  await ffw.writeFile(UQ_MAIN_N, mainFix.data.slice(0));
                  ffw.__normMain = true;
                }
                if (ffw.__log) ffw.__log.length = 0;
                code = await ffw.exec(uqBuildArgs(p, meta, quality, metaMode, preset, coverArg));
                data = null;
                try { data = await ffw.readFile('out.mp4'); } catch (e) {}
              } else {
                /* Перекодувати не вдалось. Доти в цьому разі лишалось
                   «перекодуй це відео сам» — хоч ми щойно спробували
                   це зробити й не змогли. */
                mainFix.failed = true;
              }
            }
            if (code !== 0 || !data || data.length < 1024)
              throw uqWhy(ffw, code, data, mainFix);""",
  'хук: повтор на перекодованому відео')

# Копія, яка підхопила варіант після того, як відео вже перекодували,
# мусить мати цей файл у себе: файлові системи в копій різні.
rest = sub(rest,
  """            const p = uqPickParams();
            if (ffw.__log) ffw.__log.length = 0;""",
  """            const p = uqPickParams();
            if (mainFix.data && !ffw.__normMain) {
              await ffw.writeFile(UQ_MAIN_N, mainFix.data.slice(0));
              ffw.__normMain = true;
            }
            if (ffw.__log) ffw.__log.length = 0;""",
  'хук: перекодоване відео в кожну копію')

# Сире «Failed to inject frame…» не каже, що робити. Пояснюємо.
rest = sub(rest,
  """  const head = (real || last || 'ffmpeg завершився кодом ' + code).slice(0, 200);""",
  """  let head = (real || last || 'ffmpeg завершився кодом ' + code).slice(0, 200);
  /* Ця відмова означає рівно одне: у відео МІНЯЮТЬСЯ параметри кадру
     посеред файлу, а граф склейки перебудувати неможливо. Сирий рядок
     ffmpeg цього не каже, тож перекладаємо на дію. */
  if (/inject frame into filter network/i.test(log.join(' '))) {
    const why = 'у відео змінюються параметри кадру посеред файлу (роздільність або SAR) — '
              + 'склейка такого не переживає';
    /* Три різні історії, які доти виглядали однаково. Без цього
       підпису незрозуміло, чи ми взагалі пробували перекодувати. */
    head = fix && fix.tried
      ? why + ': перекодував відео в постійний кадр — і склейка однаково впала. '
            + 'Схоже, річ у самому хуку: спробуй інший файл'
      : fix && fix.failed
        ? why + ', а перекодувати його не вдалось. Перекодуй файл сам '
              + '(постійна роздільність, h264 + aac) і спробуй ще раз'
        : why + '. Перекодуй це відео в постійний розмір і спробуй ще раз';
  }""",
  'хук: людське пояснення відмови')


# ── КАДР СКЛЕЙКИ: ОДНЕ ДЖЕРЕЛО ПРАВДИ ─────────────────────────────────
#
# «Failed to inject frame into filter network» прилітало й на файлах, де
# кадр не міняється ніде: хук і креатив однакові 1:1. Прогін справжнім
# ffmpeg рівно тими args, що їх збирає цей файл, показав, що розбіжність
# робили МИ САМІ — двома шляхами, і обидва не залежать від того, що дав
# користувач:
#
#   1. «Frame size» зсуває кадр НАШОГО відео (1080x1920 → 1112x1978), а
#      хук приводився до розміру з проби, тобто лишався 1080x1920:
#        Input link in0:v0 parameters (size 1112x1978) do not match
#        the corresponding output link in0:v0 parameters (1080x1920)
#      concat такі шматки не зводить, і далі те саме «Failed to inject
#      frame…». Тобто достатньо було ввімкнути один параметр — і склейка
#      падала на будь-якому файлі, хоч би яким правильним він був.
#
#   2. uqProbe читає розмір через <video> і мовчки віддає нулі на всьому,
#      чого браузер не декодує: HEVC з айфона, HDR, частина mov/mkv.
#      Тоді хук їхав у вгадані 1080x1920, а наше відео лишалось своїм
#      (720x1280) — та сама відмова. Той самий корінь — анаморф: <video>
#      віддає розмір ПІСЛЯ SAR (1440x1920), а граф працює в кодованих
#      пікселях (1080x1920).
#
# Лікуємо обидва корені, а не повідомлення: кадр рахується ОДИН раз
# (uqOutFrame) і хук приводиться рівно до нього; числа беремо з журналу
# самого ffmpeg (uqProbeFF), а не з браузера — ffmpeg читає заголовок і
# не вміє «не підтримувати» формат, який за секунду буде кодувати.

rest = sub(rest,
  """function uqBuildArgs(p, meta, quality, metaMode, preset, cover) {""",
  """/* Вихідний кадр варіанта. Сторони парні (yuv420p непарну не кодує) і
   зсунуті на «Frame size», якщо він увімкнений. null — розмір
   невідомий: ні браузер, ні ffmpeg його не назвали. */
function uqOutFrame(p, meta) {
  if (!meta.w || !meta.h) return null;
  const sz = p.size || { x: 0, y: 0 };
  const even = (n, v) => Math.max(2, Math.round(n * (1 + v / 100) / 2) * 2);
  return { w: even(meta.w, sz.x), h: even(meta.h, sz.y) };
}

function uqBuildArgs(p, meta, quality, metaMode, preset, cover) {""",
  'кадр: uqOutFrame')

rest = sub(rest,
  """  const durOK = Number.isFinite(meta.dur) && meta.dur > 0;
  const concatMode = !!(cover && cover.kind === 'video' && cover.plan);""",
  """  const durOK = Number.isFinite(meta.dur) && meta.dur > 0;
  /* Кадр рахуємо тут і далі користуємось тільки ним — і для нашого
     відео, і для хука. Доти ці два числа жили окремо, і «Frame size»
     розводив їх на різні розміри. */
  const out = uqOutFrame(p, meta);
  /* Склейка можлива лише коли кадр відомий. Інакше хук довелось би
     приводити до вгаданих 1080x1920, а наше відео лишалось би своїм —
     тобто ми б знову власноруч зробили розбіжність. */
  const concatMode = !!(cover && cover.kind === 'video' && cover.plan && out);""",
  'кадр: out у uqBuildArgs')

rest = sub(rest,
  """  if (meta.w && meta.h) {
    const k = 1 + (p.size || 0) / 100;
    const even = n => Math.max(2, Math.round(n * k / 2) * 2);
    const ow = even(meta.w), oh = even(meta.h);
    // Масштаб додаємо лише коли він справді щось міняє. scale=w:h у той самий
    // розмір — це повний прохід swscale по кожному кадру задарма.
    // Після кропу чи повороту кадр уже інший, там масштаб потрібен завжди.
    if (ow !== meta.w || oh !== meta.h || p.crop || p.rotate) vf.push(`scale=${ow}:${oh}`);
  }""",
  """  if (out) {
    // Масштаб додаємо лише коли він справді щось міняє. scale=w:h у той самий
    // розмір — це повний прохід swscale по кожному кадру задарма.
    // Після кропу чи повороту кадр уже інший, там масштаб потрібен завжди.
    if (out.w !== meta.w || out.h !== meta.h || p.crop || p.shift || p.rotate) vf.push(`scale=${out.w}:${out.h}`);
  }""",
  'кадр: масштаб із out')

rest = sub(rest,
  """  if (cover && cover.kind === 'video' && cover.plan) {
    const pl = cover.plan;
    const R = p.fps ? Math.max(15, Math.round(30 + p.fps)) : 30;
    const W = meta.w || 1080, H = meta.h || 1920;
    // vf уже містить і масштаб, і setsar, і fps — беремо його як є для
    // нашого відео, а cover приводимо до того самого кадру окремо.""",
  """  if (concatMode) {
    const pl = cover.plan;
    const R = p.fps ? Math.max(15, Math.round(30 + p.fps)) : 30;
    /* ТОЙ САМИЙ КАДР, ЩО В НАШОГО ВІДЕО — не розмір із проби.
       Саме тут жила поломка: наше відео їхало в out (із «Frame size»),
       а хук — у meta, і concat відмовлявся їх зводити. */
    const W = out.w, H = out.h;
    // vf уже містить і масштаб, і setsar, і fps — беремо його як є для
    // нашого відео, а cover приводимо до того самого кадру окремо.""",
  'кадр: fit хука з out')

# Приводити хук до невідомого кадру — те саме, що вгадувати. Краще
# сказати це вголос (нижче вже є шлях «варіанти без хука»), ніж зібрати
# граф, який гарантовано впаде.
rest = sub(rest,
  """async function uqNormCover(ff, meta) {
  if (!uqCover || uqCover.kind !== 'video') return null;
  const W = meta.w || 1080, H = meta.h || 1920;""",
  """async function uqNormCover(ff, meta) {
  if (!uqCover || uqCover.kind !== 'video') return null;
  // Кадр невідомий — приводити нема до чого. Вгадані 1080x1920 тут
  // колись і були причиною відмови склейки.
  if (!meta.w || !meta.h) return null;
  const W = meta.w, H = meta.h;""",
  'кадр: uqNormCover без вгадування')

rest = sub(rest,
  """async function uqNormMain(ff, meta) {
  const W = meta.w || 1080, H = meta.h || 1920;""",
  """async function uqNormMain(ff, meta) {
  if (!meta.w || !meta.h) return null;
  const W = meta.w, H = meta.h;""",
  'кадр: uqNormMain без вгадування')

rest = sub(rest,
  """let uqMainName = 'in.mp4';""",
  """let uqMainName = 'in.mp4';

/* РОЗМІР І ТРИВАЛІСТЬ — ВІД САМОГО FFMPEG, А НЕ ВІД БРАУЗЕРА.

   uqProbe читає <video>. Вона не знає HEVC з айфона, HDR і частини
   mov/mkv — і тоді мовчки віддає нулі. А ще вона віддає розмір ПІСЛЯ
   SAR: в анаморфному відео це 1440x1920 замість кодованих 1080x1920,
   тоді як граф працює саме в кодованих пікселях. Для склейки обидва
   випадки смертельні: хук приводиться до одних чисел, наше відео — до
   інших, і concat відмовляється.

   ffmpeg уже тримає цей файл у себе, і виклик без вихідного файлу просто
   друкує заголовок у журнал. Декодування тут немає — це мілісекунди на
   файл, і вони заразом роблять надійними -ss/-t (обріз) і підпис
   розміру під назвою файлу. */
async function uqProbeFF(ff, name) {
  if (ff.__log) ff.__log.length = 0;
  try { await ff.exec(['-hide_banner', '-i', name]); } catch (e) {}
  const lines = ((ff.__log) || []).map(l => String(l));
  // Роздільність у рядку Video: завжди йде після коми — так її не
  // сплутати з «0x31637661» (це тег кодека, а не розмір).
  const v = (lines.find(l => /: Video: /.test(l)) || '').match(/, (\d{2,5})x(\d{2,5})/);
  const d = (lines.find(l => /Duration: /.test(l)) || '').match(/Duration: (\d+):(\d\d):(\d\d(?:\.\d+)?)/);
  const got = { w: v ? +v[1] : 0, h: v ? +v[2] : 0,
                dur: d ? (+d[1] * 3600 + +d[2] * 60 + parseFloat(d[3])) : 0,
                audio: lines.some(l => /: Audio: /.test(l)) };
  /* ПОВОРОТ ІЗ МЕТАДАНИХ — НЕ НАШ КЛОПІТ, АЛЕ НАШІ ЧИСЛА.

     Вертикальне відео з телефону часто лежить у файлі ЛЕЖАЧИ
     (1280x720) плюс матриця повороту. ffmpeg застосовує її сам, ще до
     фільтрів (autorotate), тож у граф заходить уже 720x1280 — а в
     заголовку стоїть 1280x720. Узяти число з заголовка означало б
     розтягнути кадр і знову розвести наше відео з хуком. */
  const rot = (lines.find(l => /rotation of /.test(l)) || '').match(/rotation of (-?[0-9.]+)/);
  const turn = rot ? Math.abs(Math.round(parseFloat(rot[1])) % 180) : 0;
  if (turn === 90) { const t = got.w; got.w = got.h; got.h = t; }
  if (ff.__log) ff.__log.length = 0;
  return got;
}""",
  'кадр: проба через ffmpeg')

rest = sub(rest,
  """      uqMainName = 'in.mp4';
      const mainFix = { p: null, data: null };""",
  """      /* coverArg живе на весь прогін, а правки в ньому — на один файл.
         Доти перший файл, у якого хук не привівся, обнуляв plan
         НАЗАВЖДИ: решта черги тихо йшла без хука, а рядок про це стояв
         лише під першим файлом. */
      if (coverArg && uqCover) {
        coverArg.plan = uqCoverPlan();
        coverArg.kind = uqCover.kind || 'image';
        coverArg.dur = uqCoverDur();
        coverArg.noAudio = false;
        coverArg.file = null;
      }

      /* Числа — з ffmpeg (див. uqProbeFF). Браузерні лишаються як
         запасні: якщо ffmpeg промовчав, краще старе значення, ніж нуль. */
      try {
        const ffm = await uqProbeFF(ff, 'in.mp4');
        if (ffm.w && ffm.h) { meta.w = ffm.w; meta.h = ffm.h; }
        if (ffm.dur > 0) meta.dur = ffm.dur;
        // Дорожку видно одразу — не треба валити перший варіант, щоб
        // дізнатись, що звуку немає.
        if (coverArg && (ffm.w || ffm.dur)) coverArg.noAudio = !ffm.audio;
      } catch (e) { console.warn('uq: проба через ffmpeg не вдалась', e); }

      /* ТРИВАЛІСТЬ ХУКА — ТОЮ Ж ПРОБОЮ.

         Без неї немає плану склейки (uqCoverPlan рахує голову й хвіст
         від srcDur), і хук тихо ставав накладкою: тривалість варіанта та
         сама, на екрані жодного слова. А <video> не читає ні HEVC, ні
         частину mov — тобто цілком нормальний хук із телефону просто не
         приклеювався. ffmpeg уже тримає цей файл, тож питаємо його. */
      if (uqCover && uqCover.kind === 'video' && !(uqCover.srcDur > 0)) {
        try {
          const cm = await uqProbeFF(ff, 'cover.' + uqCover.ext);
          if (cm.dur > 0) {
            uqCover.srcDur = cm.dur;
            const hold = document.getElementById('uq-cover-dur');
            if (hold) {
              hold.max = cm.dur.toFixed(2);
              if (!(parseFloat(hold.value) > 0)) hold.value = Math.min(3, cm.dur).toFixed(1);
            }
            if (coverArg) { coverArg.plan = uqCoverPlan(); coverArg.dur = uqCoverDur(); }
          } else if (coverArg && coverArg.kind === 'video') {
            const warn = document.createElement('p');
            warn.className = 'text-[11px] font-bold text-amber-400 mt-3';
            warn.textContent = `${uqCover.name}: тривалість хука не прочитали ні браузер, ні ffmpeg `
              + `— приклеїти його неможливо, він лише накладається поверх початку. `
              + `Перекодуй хук у звичайний mp4 (h264 + aac).`;
            res.appendChild(warn);
          }
        } catch (e) { console.warn('uq: тривалість хука не прочитали', e); }
      }

      uqMainName = 'in.mp4';
      const mainFix = { p: null, data: null };""",
  'кадр: проба і скидання coverArg на кожен файл')

# Якщо розбіжність кадрів колись станеться знову — хай повідомлення
# каже саме це, а не звалює на файл користувача.
rest = sub(rest,
  """  if (/inject frame into filter network/i.test(log.join(' '))) {
    const why = 'у відео змінюються параметри кадру посеред файлу (роздільність або SAR) — '""",
  """  const mism = log.join(' ').match(/parameters \(size (\d+x\d+)[^)]*\)[^(]*\((\d+x\d+)/);
  if (mism) {
    /* Це НЕ про файл користувача: два шматки склейки отримали різний
       кадр, тобто розійшлись наші власні числа. Доти така відмова
       виглядала як «у твоєму відео міняються параметри» — і людина
       перекодовувала файл, який і так був у порядку. */
    head = `шматки склейки мають різний кадр (${mism[1]} проти ${mism[2]}) — це наша поломка, `
         + 'а не проблема файлу. Напиши про це: такого бути не має';
  } else if (/inject frame into filter network/i.test(log.join(' '))) {
    const why = 'у відео змінюються параметри кадру посеред файлу (роздільність або SAR) — '""",
  'кадр: відмова називає розбіжність')


# ── ЗВУК ХУКА ─────────────────────────────────────────────────────────
#
# Доріжку хука викидали завжди: на його секундах лягала тиша з anullsrc.
# Здебільшого так і треба — хук перебивав би звук самого креатива. Але
# буває навпаки: саме в хуку й лежить те, заради чого його ставлять.
#
# Тому галочка. А разом з нею — дві речі, без яких вона була б брехнею:
# нормалізований хук мусить НЕСТИ звук (граф бере [1:a] саме з нього), і
# доріжки в хуку може не бути зовсім — тоді мітки [1:a] не існує, і
# падає кожен варіант. Питаємо ffmpeg один раз на прогін.

rest = sub(rest,
  """async function uqNormCover(ff, meta) {""",
  """async function uqNormCover(ff, meta, keepSnd) {""",
  'хук: звук — підпис uqNormCover')

rest = sub(rest,
  """  const code = await ff.exec(['-i', 'cover.' + uqCover.ext, '-an',
    '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,`
         + `crop=${W}:${H},setsar=1,fps=30,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
    '-movflags', '+faststart', UQ_COVER_N]);""",
  """  /* Доріжку викидали завжди — на секундах хука й так була тиша. Тепер
     її можна лишити, і тоді нормалізований файл мусить її нести: саме
     з нього граф бере [1:a]. */
  const code = await ff.exec(['-i', 'cover.' + uqCover.ext,
    ...(keepSnd ? [] : ['-an']),
    '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,`
         + `crop=${W}:${H},setsar=1,fps=30,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
    ...(keepSnd ? ['-c:a', 'aac', '-ar', '44100', '-ac', '2', '-b:a', '192k'] : []),
    '-movflags', '+faststart', UQ_COVER_N]);""",
  'хук: звук — аргументи нормалізації')

rest = sub(rest,
  """const uqRand = (a, b) => a + Math.random() * (b - a);""",
  """/* ЧИ Є В ХУКА ЗВУК.

   Прохання «лишити звук хука» нічого не варте, якщо доріжки в ньому
   немає: мітки [1:a] у графі тоді не існує, і прогін падає на КОЖНОМУ
   варіанті — повідомленням про потік, якого людина не писала.

   Питаємо ffmpeg прямо: виклик без вихідного файлу просто друкує
   заголовок у журнал, декодування немає. Один раз на прогін. */
async function uqHasAudio(ff, name) {
  if (ff.__log) ff.__log.length = 0;
  try { await ff.exec(['-hide_banner', '-i', name]); } catch (e) {}
  const has = ((ff.__log) || []).some(l => /: Audio: /.test(String(l)));
  if (ff.__log) ff.__log.length = 0;
  return has;
}

const uqRand = (a, b) => a + Math.random() * (b - a);""",
  'хук: чи є звук')

rest = sub(rest,
  """      if (coverArg && coverArg.plan) {
        setStatus(`${file.name} · готую хук під кадр креатива…`);
        try { uqCover.norm = await uqNormCover(ff, meta); }""",
  """      /* Звук хука просять, а доріжки може не бути зовсім. Дізнаємось
         один раз на прогін — і кажемо вголос, бо тиха підміна виглядає
         як «галочка не працює». */
      if (coverArg && coverArg.snd && uqCover && uqCover.hasSnd === undefined) {
        uqCover.hasSnd = await uqHasAudio(ff, 'cover.' + uqCover.ext);
        if (!uqCover.hasSnd) {
          const warn = document.createElement('p');
          warn.className = 'text-[11px] font-bold text-amber-400 mt-3';
          warn.textContent = `${uqCover.name}: у хука немає звукової доріжки — `
            + `його секунди лишились тихими. Решта працює як завжди.`;
          res.appendChild(warn);
        }
      }
      if (coverArg) coverArg.snd = !!(coverArg.snd && uqCover && uqCover.hasSnd);

      if (coverArg && coverArg.plan) {
        setStatus(`${file.name} · готую хук під кадр креатива…`);
        try { uqCover.norm = await uqNormCover(ff, meta, coverArg.snd); }""",
  'хук: звук — перевірка на прогін')


# Після завантаження даних перемальовуємо парк кабінетів — там половина
# колонок рахується з daily_stats, якого на момент першого рендера ще немає.
# Гачків два, і форма виклику в них різна, тож і якір окремий для кожного.
_cab_tail = ("\n  if (typeof cabRefresh === 'function') cabRefresh();"
             "\n  if (typeof evBoot === 'function') evBoot();")
# Якорями були виклики renderDeviceGeoWidget — вони пішли разом із
# блоком Geo Breakdown. Беремо сусідні рядки тих самих двох місць.
_anchor_1 = '  if (typeof renderCreativeSidebar === \'function\') renderCreativeSidebar("");'
_anchor_2 = "  updateMilestones(filteredDataCache);\n"

rest = sub(rest, _anchor_1, _anchor_1 + _cab_tail, 'кабінети: гачок перемальовки 1')
rest = sub(rest, _anchor_2, _anchor_2 + _cab_tail, 'кабінети: гачок перемальовки 2')

# ── Телеграм: налаштування ─────────────────────────────────────────────
rest = sub(rest,
  """  // Load TL access toggles — джерелом правди є Supabase, localStorage лише як миттєвий fallback
  loadTeamLeadToggles();
}""",
  """  // Load TL access toggles — джерелом правди є Supabase, localStorage лише як миттєвий fallback
  loadTeamLeadToggles();
  if (typeof loadTelegramSettings === 'function') loadTelegramSettings();
  if (typeof setSubTabInit === 'function') setSubTabInit();
  if (typeof fbLoad === 'function') fbLoad();
  if (typeof fcLoadAutoHide === 'function') fcLoadAutoHide();
}""",
  'Телеграм і токени FB: підвантаження при відкритті налаштувань')

i = rest.rindex('</body>')
rest = rest[:i] + '<script>\n' + tgjs.strip() + '\n</script>\n\n' + rest[i:]

# Токени Facebook — окремим скриптом: він нічого не експортує в решту
# коду, лише свої window.fb* для розмітки налаштувань.
i = rest.rindex('</body>')
rest = rest[:i] + '<script>\n' + fbjs.strip() + '\n</script>\n\n' + rest[i:]

# Експорт звіту кабінета. Кличеться з панелі кабінета, але лише в момент
# малювання, тож порядок зі скриптом кабінетів ролі не грає.
i = rest.rindex('</body>')
rest = rest[:i] + '<script>\n' + repjs.strip() + '\n</script>\n\n' + rest[i:]

# Сторінки, з яких крутять. Малюється з cabRender, тож має бути
# оголошене до нього — але кличеться лише в момент малювання.
i = rest.rindex('</body>')
rest = rest[:i] + '<script>\n' + pagejs.strip() + '\n</script>\n\n' + rest[i:]

# Модерація коментарів — там само, де експорт, і з тих самих причин.
i = rest.rindex('</body>')
rest = rest[:i] + '<script>\n' + comjs.strip() + '\n</script>\n\n' + rest[i:]

# Скрипт кабінетів — до віджетів: роутер у widgets.js кличе cabInit.
i = rest.rindex('</body>')
rest = rest[:i] + '<script>\n' + cabjs.strip() + '\n</script>\n\n' + rest[i:]

# Журнал змін. Спирається на cabFacts/cabStateOf із кабінетів, але лише у
# момент виклику, тож порядок скриптів тут ролі не грає.
i = rest.rindex('</body>')
rest = rest[:i] + '<script>\n' + evjs.strip() + '\n</script>\n\n' + rest[i:]

# Домени — окрема сторінка, роутер кличе dmInit.
i = rest.rindex('</body>')
rest = rest[:i] + '<script>\n' + dmjs.strip() + '\n</script>\n\n' + rest[i:]

# ── унікалізатор статики: друга половина того самого Uniqueizer'а ──
#
# Окремою сторінкою в меню це було зайвим пунктом про ту саму задачу:
# відео вже жило у своєму вікні. Тепер там два режими, і заодно зникла
# колізія id: у моєї сторінки був свій uq-files, а старий відеорежим
# читав через getElementById саме його — тобто мовчки ламався.
rest = sub(rest,
  '''      <div>
        <label class="block text-[9px] font-black uppercase tracking-widest text-slate-500 mb-1.5">Відеофайли</label>''',
  '''      <div class="uq-tabs">
        <button type="button" id="uq-tab-video" class="uq-tab is-on" onclick="uqMode('video')">Відео</button>
        <button type="button" id="uq-tab-image" class="uq-tab" onclick="uqMode('image')">Зображення</button>
      </div>

      <!-- З DRIVE ЗА НАЗВОЮ: пишеш назву креатива — файл сам
           підтягується з папки команди в потрібний режим (uqDriveAdd). -->
      <div class="uq-drive" id="uq-drive">
        <input id="uq-drive-in" list="uq-drive-list" spellcheck="false" autocomplete="off"
          placeholder="Creative from Drive, e.g. KG_JS_674"
          onfocus="uqDriveList()" onkeydown="if(event.key==='Enter'){event.preventDefault();uqDriveAdd()}">
        <datalist id="uq-drive-list"></datalist>
        <button type="button" id="uq-drive-btn" onclick="uqDriveAdd()">Add from Drive</button>
        <span id="uq-drive-st" class="uq-drive-st"></span>
        <!-- Drive не підключений — блок сірий, а тут сказано, де його
             підключити (uqDrivePaint). -->
        <span class="uq-drive-lock">🔒 Connect Google Drive to add creatives by name —
          <button type="button" class="uq-drive-go" onclick="uqDriveSetup()">Settings → Integrations → Google Drive</button></span>
      </div>

''' + uqhtml.rstrip() + '''

      <div id="uq-pane" class="space-y-5">
      <div>
        <label class="block text-[9px] font-black uppercase tracking-widest text-slate-500 mb-1.5">Відеофайли</label>''',
  'Uniqueizer: перемикач режимів і панель зображень')

rest = sub(rest,
  '''      <div id="uq-results"></div>
    </div>''',
  '''      <div id="uq-results"></div>
      </div>
    </div>''',
  'Uniqueizer: закриваємо панель відео')

i = rest.rindex('</body>')
rest = rest[:i] + uqjs.strip() + '\n\n' + rest[i:]

# ── правила автоматичного вимикання: редактор і журнал ──
i = rest.rindex('</body>')
rest = rest[:i] + rljs.strip() + '\n\n' + rest[i:]

# ── сторінки й коментарі під ними ──
i = rest.rindex('</body>')
rest = rest[:i] + pgjs.strip() + '\n\n' + rest[i:]

# ── що всередині кабінета: кампанії й оголошення з числами ──
i = rest.rindex('</body>')
rest = rest[:i] + cdjs.strip() + '\n\n' + rest[i:]

# ── сторінка тімліда ──
i = rest.rindex('</body>')
rest = rest[:i] + tmjs.strip() + '\n\n' + rest[i:]

# ── пости на Сторінки ──
i = rest.rindex('</body>')
rest = rest[:i] + '<script>\n' + psjs.strip() + '\n</script>\n\n' + rest[i:]

# ── вікно Today: живі числа з останнього Sync now, одною таблицею ──
i = rest.rindex('</body>')
rest = rest[:i] + tdjs.strip() + '\n\n' + rest[i:]

# ── події на головному графіку: рейка під датами, блок у тултіпі ──
i = rest.rindex('</body>')
rest = rest[:i] + '<script>\n' + cejs.strip() + '\n</script>\n\n' + rest[i:]

# ── шаблони запусків: знімок кампанії, перевірка доступів, запуск на паузі ──
i = rest.rindex('</body>')
rest = rest[:i] + '<script>\n' + ltjs.strip() + '\n</script>\n\n' + rest[i:]

# ── унікалізатор: накладання, кінцівки, бібліотека (другий прохід ffmpeg) ──
rest = sub(rest,
  """            if (code !== 0 || !data || data.length < 1024)
              throw uqWhy(ffw, code, data, mainFix);
""",
  """            if (code !== 0 || !data || data.length < 1024)
              throw uqWhy(ffw, code, data, mainFix);
            /* Накладання й кінцівка — другим проходом по готовій копії. */
            if (typeof uqPostNeeded === 'function' && uqPostNeeded())
              data = await uqPostPass(ffw, data, v, uqOutFrame(p, meta), { quality, preset });
""",
  'унікалізатор: другий прохід (накладання, кінцівка)')
i = rest.rindex('</body>')
rest = rest[:i] + '<script>\n' + uqxjs.strip() + '\n</script>\n\n' + rest[i:]
# УНІКАЛІЗАТОР: «Preparing the next file… — найдовший процес».
# Під цим написом ховалось усе: перезапуск ffmpeg, читання файла, проба
# і — найдовше — підняття додаткових копій ffmpeg ПО ЧЕРЗІ (кожна
# вантажить ядро ~32 МБ і отримує свою копію відео). Тепер: ffmpeg
# перезапускається лише після великого файла (через нього й був
# перезапуск — пам'ять wasm не звільняється), копії піднімаються
# паралельно, а статус каже, що саме відбувається.
rest = sub(rest,
  """    let firstFile = true;""",
  """    let firstFile = true, uqPrevBig = false;""",
  'унікалізатор: прапорець великого файла')
rest = sub(rest,
  """      if (!firstFile) { setStatus('Готую наступний файл…'); ff = await uqFreshFFmpeg(() => {}, onProgress); }""",
  """      if (!firstFile && uqPrevBig) { setStatus('Restarting ffmpeg after a big file…'); ff = await uqFreshFFmpeg(() => {}, onProgress); }
      else if (!firstFile) { try { await ff.deleteFile('out.mp4'); } catch (e) {} }
      uqPrevBig = file.size > 40 * 1048576;
      if (!firstFile) setStatus('Reading ' + file.name + ' (' + (file.size / 1048576).toFixed(1) + ' MB)…');""",
  'унікалізатор: перезапуск лише після великого файла')
rest = sub(rest,
  """      const extra = [];
      for (let j = 1; j < jobs && !uqStop; j++) {
        try {
          const ffw = await uqNewFFmpeg();
          await ffw.writeFile('in.mp4', new Uint8Array(srcBuf.slice(0)));
          await uqWriteCover(ffw);
          extra.push(ffw);
        } catch (e) {
          // Не вистачило памʼяті на ще одну копію — працюємо тим, що вже є.
          console.warn('uq: додаткова копія ffmpeg не піднялась', e);
          break;
        }
      }
""",
  """      const extra = [];
      if (jobs > 1 && !uqStop) {
        setStatus(file.name + ' · starting ' + (jobs - 1) + ' more ffmpeg cop' + (jobs > 2 ? 'ies' : 'y') + '…');
        /* Паралельно, а не по черзі: кожна копія вантажить ядро й пише
           свою копію відео — по черзі це множило очікування на кількість копій. */
        const got = await Promise.allSettled(Array.from({ length: jobs - 1 }, async () => {
          const ffw = await uqNewFFmpeg();
          await ffw.writeFile('in.mp4', new Uint8Array(srcBuf.slice(0)));
          await uqWriteCover(ffw);
          return ffw;
        }));
        got.forEach(g => {
          if (g.status === 'fulfilled') extra.push(g.value);
          // Не вистачило памʼяті на ще одну копію — працюємо тим, що вже є.
          else console.warn('uq: додаткова копія ffmpeg не піднялась', g.reason);
        });
      }
""",
  'унікалізатор: копії ffmpeg паралельно')

# УНІКАЛІЗАТОР: ОДИН ПРОХІД ЗАМІСТЬ ДВОХ (uqedit.js → uqMergedArgs).
# Перед кодуванням кладемо в ФС файли хука/накладань; якщо об'єднаний
# прохід не вдався — той самий варіант по-старому (два проходи).
rest = sub(rest,
  """            let code = await ffw.exec(uqBuildArgs(p, meta, quality, metaMode, preset, coverArg));
""",
  """            if (typeof uqMergePrep === 'function') await uqMergePrep(ffw);
            let code = await ffw.exec(uqBuildArgs(p, meta, quality, metaMode, preset, coverArg));
            if (code !== 0 && p.__merged) {
              const lg = (ffw.__log || []).join(' ');
              if (/matches no streams|Cannot find a matching stream|does not contain any stream|\\[0:a\\]/i.test(lg)) p.__mergeNoAudio = true;
              else p.__nomerge = true;
              if (ffw.__log) ffw.__log.length = 0;
              code = await ffw.exec(uqBuildArgs(p, meta, quality, metaMode, preset, coverArg));
              if (code !== 0 && p.__merged) {
                p.__nomerge = true;
                if (ffw.__log) ffw.__log.length = 0;
                code = await ffw.exec(uqBuildArgs(p, meta, quality, metaMode, preset, coverArg));
              }
            }
""",
  'унікалізатор: один прохід із накладаннями')
rest = sub(rest,
  """            if (typeof uqPostNeeded === 'function' && uqPostNeeded())
              data = await uqPostPass(ffw, data, v, uqOutFrame(p, meta), { quality, preset });""",
  """            if (typeof uqPostNeeded === 'function' && uqPostNeeded() && !p.__merged)
              data = await uqPostPass(ffw, data, v, uqOutFrame(p, meta), { quality, preset });""",
  'унікалізатор: другий прохід лише без об\'єднання')

# Accounts: мітки, файли, рядки таблицею (acctags.js) — доповнює вікно Accounts
i = rest.rindex('</body>')
rest = rest[:i] + '<script>\n' + accjs.strip() + '\n</script>\n\n' + rest[i:]

# Звіти: «#[Назва таблиці]» → чип, що відкриває свою таблицю в Sheets
rest = sub(rest, """    // 2. Креативи, які є в базі.
    if (cids.size) raw = raw.replace(""", """    // 1б. Посилання на свої таблиці: #[Назва] (sheetsown.js).
    if (typeof stRefChip === 'function')
      raw = raw.replace(/#\\[([^\\]\\n]{1,80})\\]/g, (m, name) => hide(stRefChip(name, escapeHtml)));

    // 2. Креативи, які є в базі.
    if (cids.size) raw = raw.replace(""", 'звіти: посилання на таблиці')
rest = sub(rest, '@img1 for photos" class="w-full', '@img1 for photos  #table to link a sheet" class="w-full', 'звіти: підказка про #')
# Sheets → свої таблиці (sheetsown.js): JSON-таблиці в crm_sheets, редактор у CRM
i = rest.rindex('</body>')
rest = rest[:i] + '<script>\n' + read('sheetsown.js').strip() + '\n</script>\n\n' + rest[i:]

# ── Files у доці ──────────────────────────────────────────────────────
# Іконка для кнопки, яку ми додали в шапку вище: док збирає її разом із
# рештою (buildDock), а без свого рядка вона лишилась би з початковою
# розміткою й у ряду однакових іконок виглядала б чужою.
rest = sub(rest,
  """    users:'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8m14 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',""",
  """    users:'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8m14 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
    folder:'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',""",
  'файли: іконка дока')

rest = sub(rest,
  """    [/^accounts$/i,'users'], [/uniqueizer/i,'film'], [/^texts$/i,'text'], [/settings/i,'settings'], [/вийти|logout/i,'logout']""",
  """    [/^accounts$/i,'users'], [/uniqueizer/i,'film'], [/^texts$/i,'text'], [/^files$/i,'folder'],
    // Прілки — телефон: сюди ходять за тим, що веде в саму апку.
    [/прілк|^apps$/i,'phone'],
    [/settings/i,'settings'], [/вийти|logout/i,'logout']""",
  'файли й прілки: іконка за назвою')

# ── CSV на імпорт: кирилиця ──
# readAsText без кодування читає файл як UTF-8. Keitaro так і віддає, але
# варто комусь перезберегти вивантаження в Excel — і заголовки «інстал» та
# «реєстр» перестають збігатись, тихо, без жодної помилки. Тому читаємо
# байти й розбираємо тим самим розбирачем, що й перегляд файлів.
rest = sub(rest,
  """  const reader = new FileReader();
  reader.onload = ev => { dcParse(ev.target.result); };
  reader.readAsText(file);""",
  """  const reader = new FileReader();
  reader.onload = ev => {
    const buf = ev.target.result;
    dcParse(typeof flDecode === 'function'
      ? flDecode(buf) : new TextDecoder('utf-8').decode(buf));
  };
  reader.readAsArrayBuffer(file);""",
  'CSV: читати байтами')

# ── файли: модалка з розміткою і її скрипт ──
# Вікно, як Accounts, а не маршрут: по файл заходять між справами, і
# сторінка під ногами мінятись не повинна.
i = rest.rindex('</body>')
rest = rest[:i] + flhtml.rstrip() + '\n\n' + fljs.strip() + '\n\n' + rest[i:]

# ── асистент: вікно з питанням і сам рахувальник ──
# Вікно, а не сторінка: питання виникає посеред роботи. Числа рахує
# сам дашборд, модель складає лише план (див. build/aiask.js).
i = rest.rindex('</body>')
rest = rest[:i] + aqhtml.rstrip() + '\n\n' + aqjs.strip() + '\n\n' + rest[i:]



# ── Accounts: типовий фільтр «активні» + кеш між відкриттями ───────────
rest = sub(rest,
  """let accRows = [];
let accHasStatusCol = true;""",
  """let accRows = [];
let accTeam = '';          // для якої команди лежить кеш
let accHasStatusCol = true;""",
  'Accounts: памʼять про команду кешу')

# Типово показуємо робочі кабінети. Їх десятки, і серед них губляться ті,
# з якими справді працюєш; бани й проблеми — на відстані одного кліку по
# плитці, яка й так є фільтром.
rest = sub(rest,
  """// Фільтр по статусу живе прямо на плитках з лічильниками: цифра і кнопка —
// це одне й те саме, тож не додаємо ще один селект у й без того щільну шапку.
let accFilter = '';""",
  """// Фільтр по статусу живе прямо на плитках з лічильниками: цифра і кнопка —
// це одне й те саме, тож не додаємо ще один селект у й без того щільну шапку.
// Типово стоїть «active»: кабінетів десятки, і серед мертвих губляться ті,
// з якими працюєш. Бани й проблеми — один клік по своїй плитці.
const ACC_FILTER_DEFAULT = 'active';
let accFilter = ACC_FILTER_DEFAULT;""",
  'Accounts: типовий фільтр active')

rest = sub(rest,
  """async function openAccountsModal() {
  document.getElementById('accounts-modal').classList.remove('hidden');
  accFilter = '';
  const body = document.getElementById('accounts-modal-body');
  body.innerHTML = '<p class="text-center opacity-40 py-16 text-xs font-black uppercase tracking-widest">Завантаження…</p>';
  try {
    accRows = await sbFetchAll('accounts_mapping',
      q => q.eq('team_name', currentTeam).order('account_id', { ascending: true }));
    accHasStatusCol = !accRows.length || 'status' in accRows[0];
    /* Питаємо рядок, а не базу: select('*') віддає всі колонки, які
       є, тож наявність поля в рядку — це і є відповідь. */
    accOwnCol = !accRows.length || ACC_OWN in accRows[0];
    accRows = accDropLiveArch(accRows);
  } catch (e) {
    body.innerHTML = `<p class="text-center text-rose-400 py-16 text-xs font-bold">Помилка: ${e.message}</p>`;
    return;
  }
  renderAccountsModal();
}""",
  """async function openAccountsModal() {
  document.getElementById('accounts-modal').classList.remove('hidden');
  accFilter = ACC_FILTER_DEFAULT;
  const body = document.getElementById('accounts-modal-body');

  // Уже завантажене показуємо одразу, а свіже тягнемо фоном. Раніше кожне
  // відкриття впиралось у повний запит до бази, і на сотні кабінетів вікно
  // просто висіло на «Завантаження…» щоразу.
  const cached = accRows.length && accTeam === currentTeam;
  if (cached) renderAccountsModal();
  else body.innerHTML = '<p class="text-center opacity-40 py-16 text-xs font-black uppercase tracking-widest">Завантаження…</p>';

  try {
    accRows = await sbFetchAll('accounts_mapping',
      q => q.eq('team_name', currentTeam).order('account_id', { ascending: true }));
    accTeam = currentTeam;
    accHasStatusCol = !accRows.length || 'status' in accRows[0];
    /* Питаємо рядок, а не базу: select('*') віддає всі колонки, які
       є, тож наявність поля в рядку — це і є відповідь. */
    accOwnCol = !accRows.length || ACC_OWN in accRows[0];
    accRows = accDropLiveArch(accRows);
  } catch (e) {
    // З кешем на екрані помилка фонового оновлення не має стирати список —
    // краще трохи застарілі дані, ніж порожнє вікно.
    if (!cached) body.innerHTML = `<p class="text-center text-rose-400 py-16 text-xs font-bold">Помилка: ${e.message}</p>`;
    return;
  }
  renderAccountsModal();
}""",
  'Accounts: кеш і фоновe оновлення')

rest = sub(rest,
  """            let code = await ffw.exec(uqBuildArgs(p, meta, quality, metaMode, preset, coverArg));
""",
  """            let code = await ffw.exec(uqBuildArgs(p, meta, quality, metaMode, preset, coverArg));
            /* Фільтра filter_units у цій збірці ffmpeg немає — без нього. */
            if (code !== 0 && !uqNoBsf && /filter_units|bitstream filter/i.test(((ffw.__log || []).join(' ')))) {
              uqNoBsf = true;
              if (ffw.__log) ffw.__log.length = 0;
              code = await ffw.exec(uqBuildArgs(p, meta, quality, metaMode, preset, coverArg));
            }
""",
  'унікалізатор: без filter_units, якщо його немає')

# УНІКАЛІЗАТОР: РОЗМІР ВИХОДУ = РОЗМІР ВХОДУ.
# «якщо вхідне відео було 1090x1090 — щоб таке й було, просто сама
# картинка всередині обрізалась і розтягувалась до розміру вхідного».
# Дві дірки: «Frame size» міняв роздільність виходу, а коли проба не
# дала розмір (HEVC з айфона тощо), після кропу кадр лишався меншим.
# Тепер «Frame size» — це додатковий зум усередині кадру, а масштаб
# назад до вихідного є завжди (без проби — відносно обрізаного кадру).
rest = sub(rest,
  """  const sz = p.size || { x: 0, y: 0 };
  const even = (n, v) => Math.max(2, Math.round(n * (1 + v / 100) / 2) * 2);
  return { w: even(meta.w, sz.x), h: even(meta.h, sz.y) };""",
  """  const even = n => Math.max(2, Math.round(n / 2) * 2);
  return { w: even(meta.w), h: even(meta.h) };""",
  'унікалізатор: кадр виходу = кадр входу')
rest = sub(rest,
  """    (p.crop || 0) + (p.rotate ? Math.min(4, Math.abs(p.rotate) * 2) : 0),""",
  """    (p.crop || 0) + (p.rotate ? Math.min(4, Math.abs(p.rotate) * 2) : 0)
      + (p.size ? Math.max(Math.abs(p.size.x || 0), Math.abs(p.size.y || 0)) : 0),""",
  'унікалізатор: Frame size = зум усередині')
rest = sub(rest,
  """    if (out.w !== meta.w || out.h !== meta.h || p.crop || p.shift || p.rotate) vf.push(`scale=${out.w}:${out.h}`);""",
  """    if (out.w !== meta.w || out.h !== meta.h || cropF < 1 || p.crop || p.shift || p.rotate) vf.push(`scale=${out.w}:${out.h}`);""",
  'унікалізатор: масштаб назад завжди після кропу')
rest = sub(rest,
  """  if (!meta.w || !meta.h) vf.push('scale=trunc(iw/2)*2:trunc(ih/2)*2');""",
  """  if (!meta.w || !meta.h) vf.push(cropF < 1
    ? `scale=trunc(iw/${cropF.toFixed(4)}/2)*2:trunc(ih/${cropF.toFixed(4)}/2)*2`
    : 'scale=trunc(iw/2)*2:trunc(ih/2)*2');""",
  'унікалізатор: без проби — назад до вихідного розміру')

# віджети — останнім скриптом перед закриттям body
i = rest.rindex('</body>')
rest = rest[:i] + widgets + '\n' + rest[i:]

out.append(rest)

# ─────────── інтерфейс англійською ───────────
# Найдовші фрази першими, щоб коротші не рвали вже перекладені.
import i18n, re as _re
doc = '\n'.join(out)

# ─────────── ЩО НЕ ПЕРЕКЛАДАЄМО ───────────
# Словник іде по всьому документу суцільно, і це нормально для підписів
# інтерфейсу. Але є текст, який мусить лишитись українським — довідка в
# унікалізаторі, яку саме такою й просили. Без виїмки вона виходила
# напівперекладеною: «Crop, Нахил, Grain, Colour».
#
# Межі позначені в розмітці явно: <!--UA--> … <!--/UA-->. Маркер, а не
# пошук по класу: клас колись перейменують, і виїмка тихо перестане
# працювати — а помітиться це лише в чужому інтерфейсі.
_keep = _re.findall(r'<!--UA-->(.*?)<!--/UA-->', doc, _re.S)
if not _keep:
    sys.exit('виїмка <!--UA--> нічого не знайшла — перевір маркери в розмітці')
for _i in range(len(_keep)):
    doc = doc.replace('<!--UA-->' + _keep[_i] + '<!--/UA-->', '\x00KEEPUA%d\x00' % _i, 1)
# Короткі ключі замінюємо ТІЛЬКИ як цілі слова. Без цього «час» перетворював
# «одночасно» на «одноtimeно», а «країн» робило з «українські» — «уcountriesські».
# Довгі фрази однозначні самі по собі, там достатньо звичайної заміни.
for ua, en in sorted(i18n.LONG.items(), key=lambda kv: -len(kv[0])):
    if len(ua) <= 6:
        doc = _re.sub(r'(?<!\w)' + _re.escape(ua) + r'(?!\w)', en.replace('\\', '\\\\'), doc)
    else:
        doc = doc.replace(ua, en)
for ua, en in i18n.SHORT.items():
    for a, b in ((f'>{ua}<', f'>{en}<'), (f'"{ua}"', f'"{en}"'), (f"'{ua}'", f"'{en}'")):
        doc = doc.replace(a, b)

# Повертаємо українські блоки на місце — уже без маркерів.
for _i, _txt in enumerate(_keep):
    _ph = '\x00KEEPUA%d\x00' % _i
    if doc.count(_ph) != 1:
        sys.exit('виїмка <!--UA-->: заповнювач %d знайдено %d разів замість 1'
                 % (_i, doc.count(_ph)))
    doc = doc.replace(_ph, _txt)

# Штамп збірки. Підставляється в останню мить, щоб потрапив і в сайдбар,
# і в <meta> — друге видно прямо у view-source, без відкривання сторінки.
import datetime as _dt
_stamp = _dt.datetime.now().strftime('build %d.%m %H:%M')
if doc.count('BUILD__STAMP__') != 1:
    sys.exit(f'штамп збірки: знайдено {doc.count("BUILD__STAMP__")} місць замість 1')
doc = doc.replace('BUILD__STAMP__', _stamp)
# Підказка «Frame size» тепер про зум усередині, а не про роздільність.
if doc.count("hint:'slightly different output resolution'") == 1:
    doc = doc.replace("hint:'slightly different output resolution'", "hint:'picture zoomed in a little — the video keeps its size'")
doc = doc.replace('<head>', '<head>\n  <meta name="build" content="' + _stamp + '">', 1)

# ── Tailwind: компілюємо tw.css з готового index.html ──
# Посилання — в кінець <head>, туди ж, куди cdn.tailwindcss.com дописував
# свій <style>: утиліти й далі перекривають design.css там, де перекривали.
import subprocess as _sp, hashlib as _hl
if doc.count('</head>') < 1:
    sys.exit('немає </head> для tw.css')
doc = doc.replace('</head>', '  <link rel="stylesheet" href="tw.css?v=TW__HASH__">\n</head>', 1)
open(OUT, 'w', encoding='utf-8').write(doc)
_twd = os.path.join(HERE if 'HERE' in globals() else os.path.dirname(os.path.abspath(__file__)), 'tw')
_twbin = os.path.join(_twd, 'node_modules', '.bin', 'tailwindcss')
_twcss = os.path.join(ROOT, 'tw.css')
if not os.path.exists(_twbin):
    try: _sp.run(['npm', 'install', '--silent'], cwd=_twd, check=True)
    except Exception as e: print('УВАГА: tailwind не встановився (' + str(e) + ') — лишаю старий tw.css')
if os.path.exists(_twbin):
    _sp.run([_twbin, '-c', os.path.join(_twd, 'tailwind.config.js'), '-i', os.path.join(_twd, 'in.css'),
             '-o', _twcss, '--minify'], check=True, stdout=_sp.DEVNULL, stderr=_sp.DEVNULL)
if not os.path.exists(_twcss):
    sys.exit('tw.css не зібрався, а CDN уже прибраний — сторінка була б без стилів')
# Методичка в Settings → General: хеш PDF, щоб оновлена не бралась із кешу.
_man = os.path.join(ROOT, 'docs', 'manual', 'Metodychka_CRM.pdf')
doc = doc.replace('MANUAL__HASH__', _hl.md5(open(_man, 'rb').read()).hexdigest()[:10] if os.path.exists(_man) else '0')
doc = doc.replace('TW__HASH__', _hl.md5(open(_twcss, 'rb').read()).hexdigest()[:10])
open(OUT, 'w', encoding='utf-8').write(doc)
# Поруч кладемо той самий штамп окремим файлом: сторінка читає його повз
# кеш і так дізнається, що сама застаріла.
open(os.path.join(ROOT, 'build.txt'), 'w', encoding='utf-8').write(_stamp + '\n')
print('OK →', OUT)
