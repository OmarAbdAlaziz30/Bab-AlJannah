
/* باب الجنة - app.js */
(() => {
  'use strict';

  // ---------- Data ----------
  const PAGES = window.__QCF_PAGES__ || {};
  const SURAHS = window.__SURAHS__ || [];
  const ADHKAR_DATA = window.__ADHKAR__ || { categories: [] };
  const QURAN_TEXT = window.__QURAN_TEXT__ || [];
  const TAFSIR = window.__TAFSIR_MUYASSAR__ || {};
  const PAGE_AYAHS = window.__PAGE_AYAHS__ || {};
  const AYAH_BY_KEY = {};
  for (const ay of QURAN_TEXT) AYAH_BY_KEY[ay.s + ':' + ay.a] = ay.t;
  const SURAH_AYAHS = {};
  for (const ay of QURAN_TEXT) (SURAH_AYAHS[ay.s] = SURAH_AYAHS[ay.s] || []).push(ay.a);
  const TOTAL_PAGES = 604;

  // Juz start pages (standard Madani mushaf)
  const JUZ_START = [1,22,42,62,82,102,121,142,162,182,201,222,242,262,282,302,322,342,362,382,402,422,442,462,482,502,522,542,562,582];
  const JUZ_NAMES = ['الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع','العاشر','الحادي عشر','الثاني عشر','الثالث عشر','الرابع عشر','الخامس عشر','السادس عشر','السابع عشر','الثامن عشر','التاسع عشر','العشرون','الحادي والعشرون','الثاني والعشرون','الثالث والعشرون','الرابع والعشرون','الخامس والعشرون','السادس والعشرون','السابع والعشرون','الثامن والعشرون','التاسع والعشرون','الثلاثون'];

  // ---------- State ----------
  const state = {
    page: clamp(int(localStorage.getItem('bj_page'), 1), 1, TOTAL_PAGES),
    view: localStorage.getItem('bj_view') || 'mushaf',
    fontScale: clamp(float(localStorage.getItem('bj_fontScale'), 100), 70, 150),
    theme: localStorage.getItem('bj_theme') || 'light',
    showFrame: localStorage.getItem('bj_frame') !== '0',
    sideTab: 'surahs',
    adhkarCat: (ADHKAR_DATA.categories && ADHKAR_DATA.categories[0] && ADHKAR_DATA.categories[0].id) || 'morning_evening',
    tafsirMode: 'page',
    tafsirPage: clamp(int(localStorage.getItem('bj_page'), 1), 1, TOTAL_PAGES),
    tafsirSurah: 1,
    bookmarks: loadJSON('bj_bookmarks', []),
  };

  // ---------- Helpers ----------
  function int(v, d) { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; }
  function float(v, d) { const n = parseFloat(v); return Number.isFinite(n) ? n : d; }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function loadJSON(k, def) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? def; } catch { return def; } }
  function saveJSON(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
  function $(id) { return document.getElementById(id); }
  function q(sel, ctx=document) { return ctx.querySelector(sel); }
  function qa(sel, ctx=document) { return Array.from(ctx.querySelectorAll(sel)); }

  function toArabicDigits(num) {
    const map = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
    return String(num).split('').map(c => map[c] !== undefined ? map[c] : c).join('');
  }

  function getJuzForPage(page) {
    let j = 1;
    for (let i = 0; i < JUZ_START.length; i++) {
      if (page >= JUZ_START[i]) j = i + 1;
    }
    return j;
  }

  function getSurahForPage(page) {
    let found = SURAHS[0];
    for (const s of SURAHS) {
      if (s.p <= page) found = s;
      else break;
    }
    return found || { n: 1, name: 'الفاتحة', p: 1 };
  }

  function getSurahByNumber(n) {
    return SURAHS.find(s => s.n === n) || SURAHS[0];
  }

  function pageFontName(page) {
    return 'QCF_P' + String(page).padStart(3, '0');
  }
  function fontFileName(fontName) {
    return fontName + '.TTF';
  }

  // ---------- Font loading ----------
  const loadedFonts = new Set();
  const loadingFonts = new Map();
  let fontStyleEl = null;

  function ensureFontStyleEl() {
    if (!fontStyleEl) {
      fontStyleEl = document.createElement('style');
      fontStyleEl.id = 'qcf-font-faces';
      document.head.appendChild(fontStyleEl);
    }
    return fontStyleEl;
  }

  function injectFontFace(fontName) {
    const el = ensureFontStyleEl();
    // avoid duplicate
    if (el.textContent.indexOf(`font-family:'${fontName}'`) !== -1) return;
    const file = 'assets/fonts/qcf/' + fontFileName(fontName);
    el.textContent += `@font-face{font-family:'${fontName}';src:url('${file}') format('truetype');font-display:block;}\n`;
  }

  function ensureFontLoaded(fontName) {
    if (loadedFonts.has(fontName)) return Promise.resolve();
    if (loadingFonts.has(fontName)) return loadingFonts.get(fontName);
    // Inject @font-face (works well even on file://)
    injectFontFace(fontName);
    const file = 'assets/fonts/qcf/' + fontFileName(fontName);
    const p = (async () => {
      try {
        // Try FontFace API too for explicit load timing
        if (typeof FontFace !== 'undefined') {
          const face = new FontFace(fontName, `url("${file}")`);
          const loaded = await face.load();
          document.fonts.add(loaded);
        } else {
          await document.fonts.load(`24px "${fontName}"`);
        }
      } catch (e) {
        // @font-face injection may still work; wait for fonts.ready as fallback
        try { await document.fonts.load(`24px "${fontName}"`); } catch(_) {}
      }
      loadedFonts.add(fontName);
      loadingFonts.delete(fontName);
    })();
    loadingFonts.set(fontName, p);
    return p;
  }

  function preloadPageFonts(page) {
    const pagesToLoad = [page - 1, page, page + 1].filter(p => p >= 1 && p <= TOTAL_PAGES);
    const fontNames = new Set(['QCF_BSML']);
    for (const p of pagesToLoad) fontNames.add(pageFontName(p));
    // Also include fonts referenced in the actual page data (safe)
    const pdata = PAGES[String(page)];
    if (Array.isArray(pdata)) {
      for (const line of pdata) {
        for (const item of line) {
          if (item && item[0]) fontNames.add(item[0].replace('.TTF','').replace('.ttf',''));
        }
      }
    }
    return Promise.all(Array.from(fontNames).map(ensureFontLoaded));
  }

  // ---------- Rendering: Mushaf Page ----------
  const mushafPageEl = $('mushafPage');
  const pageHeaderSurah = $('pageHeaderSurah');
  const pageHeaderJuz = $('pageHeaderJuz');
  const pageFooterNum = $('pageFooterNum');
  const ribbonSurah = $('ribbonSurah');
  const ribbonJuz = $('ribbonJuz');
  const pageSlider = $('pageSlider');
  const pageInput = $('pageInput');
  const bookmarkBtn = $('bookmarkBtn');

  function renderPage(page) {
    state.page = clamp(page, 1, TOTAL_PAGES);
    localStorage.setItem('bj_page', String(state.page));

    const surah = getSurahForPage(state.page);
    const juz = getJuzForPage(state.page);

    pageHeaderSurah.textContent = 'سُورَةُ ' + surah.name;
    pageHeaderJuz.textContent = 'الجزء ' + toArabicDigits(juz);
    pageFooterNum.textContent = toArabicDigits(state.page);
    ribbonSurah.textContent = surah.name;
    ribbonJuz.textContent = toArabicDigits(juz);
    pageSlider.value = String(state.page);
    pageInput.value = String(state.page);

    syncBookmarkBtn();
    highlightActiveSurah();
    highlightActiveJuz();

    const data = PAGES[String(state.page)];
    mushafPageEl.innerHTML = '';

    if (!data || !Array.isArray(data)) {
      mushafPageEl.innerHTML = '<div class="page-loading"><div class="loading-ornament">۞</div><p>تعذّر تحميل هذه الصفحة</p></div>';
      return;
    }

    // Build lines
    const frag = document.createDocumentFragment();
    data.forEach((line, idx) => {
      const lineEl = document.createElement('div');
      lineEl.className = 'quran-line';

      // detect basmala / surah header by font
      let lineFont = '';
      let isBasmala = false;
      let isHeader = false;
      for (const item of line) {
        if (!item) continue;
        const fname = (item[0] || '').toUpperCase();
        if (fname.indexOf('BSML') !== -1) {
          isBasmala = true;
          lineFont = 'QCF_BSML';
        } else {
          lineFont = (item[0] || '').replace('.TTF','').replace('.ttf','');
        }
      }
      // Heuristic: BSML font lines that are short / specific glyphs can be surah headers OR basmallah.
      // In many QCF packs: BSML is used for basmallah and surah names frames.
      // We'll style them slightly differently based on neighbors/length.
      if (isBasmala) {
        // If it's the very first line on many pages it's often a header, but not always.
        // We'll mark as basmala-line generally; CSS gives it nice spacing.
        lineEl.classList.add('bismillah-line');
      }

      for (const item of line) {
        if (!item) continue;
        const fontName = (item[0] || '').replace('.TTF','').replace('.ttf','');
        const text = item[1] || '';
        const span = document.createElement('span');
        span.className = 'qcf';
        span.style.fontFamily = '"' + fontName + '", "Amiri", serif';
        span.textContent = text;
        lineEl.appendChild(span);
      }

      frag.appendChild(lineEl);
    });

    mushafPageEl.appendChild(frag);

    // Load fonts for this page then show crisp
    applyFontScale();
    mushafPageEl.style.visibility = 'hidden';
    preloadPageFonts(state.page).then(() => {
      applyFontScale();
      mushafPageEl.style.visibility = 'visible';
    }).catch(() => {
      mushafPageEl.style.visibility = 'visible';
    });
  }

  function applyFontScale() {
    const scale = state.fontScale / 100;
    const lines = qa('.quran-line', mushafPageEl);
    // base sizes responsive: we'll set via CSS variable-like inline
    const base = window.innerWidth <= 420 ? 17 : window.innerWidth <= 600 ? 19 : window.innerWidth <= 860 ? 22 : window.innerWidth <= 1200 ? 24 : 28;
    lines.forEach(l => { l.style.fontSize = (base * scale).toFixed(1) + 'px'; });
    const val = $('fontSizeVal');
    if (val) val.textContent = state.fontScale + '%';
  }

  function goToPage(p) {
    renderPage(clamp(int(p, state.page), 1, TOTAL_PAGES));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---------- Sidebar: Surahs ----------
  const surahListEl = $('surahList');
  function buildSurahList(filter='') {
    const qf = filter.trim();
    surahListEl.innerHTML = '';
    const list = SURAHS.filter(s => !qf || s.name.indexOf(qf) !== -1 || String(s.n) === qf);
    for (const s of list) {
      const li = document.createElement('li');
      li.className = 'surah-item';
      li.dataset.surah = String(s.n);
      li.dataset.page = String(s.p);
      li.innerHTML = `
        <div class="surah-num"><span>${toArabicDigits(s.n)}</span></div>
        <div class="surah-meta">
          <div class="surah-name">${s.name}</div>
          <div class="surah-sub">${s.a} آية</div>
        </div>
        <div class="surah-page">ص ${toArabicDigits(s.p)}</div>
      `;
      li.addEventListener('click', () => {
        goToPage(s.p);
        closeSidebar();
      });
      surahListEl.appendChild(li);
    }
  }

  function highlightActiveSurah() {
    const current = getSurahForPage(state.page);
    qa('.surah-item', surahListEl).forEach(el => {
      el.classList.toggle('active', int(el.dataset.surah, 0) === current.n);
    });
  }

  // ---------- Sidebar: Juz ----------
  const juzListEl = $('juzList');
  function buildJuzList() {
    juzListEl.innerHTML = '';
    for (let i = 0; i < 30; i++) {
      const juzNum = i + 1;
      const start = JUZ_START[i];
      const end = (i < 29 ? JUZ_START[i+1] - 1 : 604);
      const li = document.createElement('li');
      li.className = 'juz-item';
      li.dataset.juz = String(juzNum);
      li.innerHTML = `
        <span class="juz-name">الجزء ${toArabicDigits(juzNum)} <span style="color:var(--ink-muted);font-weight:600">— ${JUZ_NAMES[i]}</span></span>
        <span class="juz-range">ص ${toArabicDigits(start)}</span>
      `;
      li.addEventListener('click', () => { goToPage(start); closeSidebar(); });
      juzListEl.appendChild(li);
    }
  }

  function highlightActiveJuz() {
    const j = getJuzForPage(state.page);
    qa('.juz-item', juzListEl).forEach(el => {
      el.classList.toggle('active', int(el.dataset.juz, 0) === j);
    });
  }

  // ---------- Bookmarks ----------
  function syncBookmarkBtn() {
    const has = state.bookmarks.some(b => b.page === state.page);
    bookmarkBtn.classList.toggle('bookmarked', has);
    const icon = $('bookmarkIcon');
    if (icon) {
      icon.setAttribute('fill', has ? 'currentColor' : 'none');
    }
  }

  function toggleBookmark() {
    const idx = state.bookmarks.findIndex(b => b.page === state.page);
    if (idx >= 0) {
      state.bookmarks.splice(idx, 1);
    } else {
      const surah = getSurahForPage(state.page);
      state.bookmarks.unshift({
        page: state.page,
        surah: surah.name,
        juz: getJuzForPage(state.page),
        ts: Date.now()
      });
    }
    saveJSON('bj_bookmarks', state.bookmarks);
    syncBookmarkBtn();
    renderBookmarks();
  }

  function renderBookmarks() {
    const list = $('bookmarkList');
    const empty = $('bookmarksEmpty');
    list.innerHTML = '';
    if (!state.bookmarks.length) {
      empty.style.display = 'block';
      return;
    }
    empty.style.display = 'none';
    state.bookmarks.forEach((b, i) => {
      const li = document.createElement('li');
      li.className = 'bookmark-item';
      li.innerHTML = `
        <div class="bookmark-info">
          <div class="bookmark-title">صفحة ${toArabicDigits(b.page)} — ${b.surah}</div>
          <div class="bookmark-sub">الجزء ${toArabicDigits(b.juz)}</div>
        </div>
        <button class="bookmark-del" aria-label="حذف العلامة">حذف</button>
      `;
      li.querySelector('.bookmark-info').addEventListener('click', () => { goToPage(b.page); closeSidebar(); });
      li.querySelector('.bookmark-del').addEventListener('click', (e) => {
        e.stopPropagation();
        state.bookmarks.splice(i, 1);
        saveJSON('bj_bookmarks', state.bookmarks);
        syncBookmarkBtn();
        renderBookmarks();
      });
      list.appendChild(li);
    });
  }

  // ---------- Adhkar ----------
  const adhkarCatsEl = $('adhkarCats');
  const adhkarListEl = $('adhkarList');

  // category icons (simple)
  const CAT_ICONS = {
    morning_evening: '☀️',
    before_prayer: '🕌',
    after_prayer: '🤲',
    sleep: '🌙',
    wake: '🌅',
    duas: '💚'
  };

  function buildAdhkarCats() {
    adhkarCatsEl.innerHTML = '';
    const cats = ADHKAR_DATA.categories || [];
    cats.forEach(cat => {
      const btn = document.createElement('button');
      btn.className = 'cat-pill' + (cat.id === state.adhkarCat ? ' active' : '');
      btn.dataset.cat = cat.id;
      const icon = CAT_ICONS[cat.id] || '✦';
      btn.innerHTML = `<span style="margin-left:6px">${icon}</span>${cat.name}`;
      btn.addEventListener('click', () => {
        state.adhkarCat = cat.id;
        qa('.cat-pill', adhkarCatsEl).forEach(b => b.classList.toggle('active', b.dataset.cat === cat.id));
        renderAdhkarList();
      });
      adhkarCatsEl.appendChild(btn);
    });
  }

  function renderAdhkarList() {
    adhkarListEl.innerHTML = '';
    const cats = ADHKAR_DATA.categories || [];
    const cat = cats.find(c => c.id === state.adhkarCat) || cats[0];
    if (!cat) return;
    (cat.items || []).forEach((item, idx) => {
      const card = document.createElement('article');
      card.className = 'dhikr-card';
      const count = int(item.count, 1) || 1;
      const virtue = item.virtue ? `<div class="dhikr-virtue"><span class="virtue-badge">الفضل</span><span class="virtue-text">${escapeHtml(item.virtue)}</span></div>` : '';
      const grade = item.grade ? `<span class="dhikr-grade">${escapeHtml(item.grade)}</span>` : '';
      card.innerHTML = `
        <div class="dhikr-text">${escapeHtml(item.text || '')}</div>
        ${virtue}
        <div class="dhikr-footer">
          <div class="dhikr-source"><strong>المصدر:</strong> ${escapeHtml(item.source || '')} ${grade}</div>
          <div class="dhikr-counter">
            <button class="counter-btn" data-remaining="${count}" data-total="${count}" aria-label="تسبيح">${toArabicDigits(count)}</button>
            <span class="counter-remaining">المتبقي: <span class="rem-val">${toArabicDigits(count)}</span></span>
          </div>
        </div>
      `;
      const btn = card.querySelector('.counter-btn');
      const remVal = card.querySelector('.rem-val');
      btn.addEventListener('click', () => {
        let rem = int(btn.dataset.remaining, 0);
        if (rem > 0) rem--;
        btn.dataset.remaining = String(rem);
        btn.textContent = rem === 0 ? '✓' : toArabicDigits(rem);
        remVal.textContent = toArabicDigits(rem);
        btn.classList.toggle('done', rem === 0);
        // small haptic-like visual pulse
        btn.style.transform = 'scale(0.94)';
        setTimeout(() => { btn.style.transform = ''; }, 100);
      });
      // long press / double click to reset
      btn.addEventListener('dblclick', (e) => {
        e.preventDefault();
        btn.dataset.remaining = String(count);
        btn.textContent = toArabicDigits(count);
        remVal.textContent = toArabicDigits(count);
        btn.classList.remove('done');
      });
      adhkarListEl.appendChild(card);
    });
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g,'&amp;')
      .replace(/</g,'&lt;')
      .replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;')
      .replace(/'/g,'&#39;');
  }

  // ---------- Tafsir Al-Muyassar ----------
  function buildTafsirSurahSelect() {
    const sel = $('tafsirSurahSelect');
    if (!sel) return;
    sel.innerHTML = '';
    SURAHS.forEach(s => {
      const opt = document.createElement('option');
      opt.value = String(s.n);
      opt.textContent = toArabicDigits(s.n) + '. ' + s.name;
      sel.appendChild(opt);
    });
    sel.value = String(state.tafsirSurah || 1);
    sel.addEventListener('change', () => {
      state.tafsirMode = 'surah';
      state.tafsirSurah = int(sel.value, 1);
      syncTafsirModeUI();
      renderTafsir();
    });
  }

  function syncTafsirModeUI() {
    qa('.tafsir-mode').forEach(b => b.classList.toggle('active', b.dataset.tmode === state.tafsirMode));
    const pageNav = $('tafsirPageNav');
    const surahNav = $('tafsirSurahNav');
    if (pageNav) pageNav.classList.toggle('hidden', state.tafsirMode !== 'page');
    if (surahNav) surahNav.classList.toggle('hidden', state.tafsirMode !== 'surah');
    const sel = $('tafsirSurahSelect');
    if (sel) sel.value = String(state.tafsirSurah || 1);
    const label = $('tafsirPageLabel');
    if (label) label.textContent = 'الصفحة ' + toArabicDigits(state.tafsirPage);
  }

  function renderTafsir() {
    const list = $('tafsirList');
    if (!list) return;
    syncTafsirModeUI();
    list.innerHTML = '';
    let keys = [];
    if (state.tafsirMode === 'page') {
      keys = PAGE_AYAHS[String(state.tafsirPage)] || [];
      if (!keys.length) {
        const surah = getSurahForPage(state.tafsirPage);
        (SURAH_AYAHS[surah.n] || []).forEach(a => keys.push(surah.n + ':' + a));
      }
    } else {
      (SURAH_AYAHS[state.tafsirSurah] || []).forEach(a => keys.push(state.tafsirSurah + ':' + a));
    }

    if (!keys.length) {
      list.innerHTML = '<div class="tafsir-empty">لا يوجد تفسير متاح لهذا الموضع.</div>';
      return;
    }

    const frag = document.createDocumentFragment();
    let currentSurah = 0;
    for (const key of keys) {
      const parts = key.split(':');
      const sn = int(parts[0], 1);
      const an = int(parts[1], 1);
      const surah = getSurahByNumber(sn);
      const ayahText = AYAH_BY_KEY[key] || '';
      const tafsirText = TAFSIR[key] || '';
      if (!ayahText && !tafsirText) continue;

      if (sn !== currentSurah) {
        currentSurah = sn;
        const head = document.createElement('div');
        head.className = 'tafsir-surah-head';
        head.innerHTML = '<span class="tafsir-surah-ornament">۞</span><span>سورة ' + escapeHtml(surah.name) + '</span><span class="tafsir-surah-ornament">۞</span>';
        frag.appendChild(head);
      }

      const card = document.createElement('article');
      card.className = 'tafsir-card';
      card.dataset.key = key;
      card.innerHTML =
        '<div class="tafsir-ayah-head"><span class="tafsir-ayah-label">الآية ' + toArabicDigits(an) + '</span>' +
        '<span class="tafsir-ayah-num">﴿' + toArabicDigits(an) + '﴾</span></div>' +
        (ayahText ? '<div class="tafsir-ayah-text">' + escapeHtml(ayahText) + '</div>' : '') +
        (tafsirText ? '<div class="tafsir-body"><span class="tafsir-badge">التفسير الميسر</span><p>' + escapeHtml(tafsirText) + '</p></div>' : '');
      frag.appendChild(card);
    }
    list.appendChild(frag);
  }

  function showTafsirForPage(page) {
    state.tafsirMode = 'page';
    state.tafsirPage = clamp(int(page, state.page), 1, TOTAL_PAGES);
    const surah = getSurahForPage(state.tafsirPage);
    state.tafsirSurah = surah.n;
    setView('tafsir');
    const content = q('.content');
    if (content) content.scrollTop = 0;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function bindTafsirEvents() {
    const tafsirPageBtn = $('tafsirPageBtn');
    if (tafsirPageBtn) tafsirPageBtn.addEventListener('click', () => showTafsirForPage(state.page));

    qa('.tafsir-mode').forEach(btn => {
      btn.addEventListener('click', () => {
        state.tafsirMode = btn.dataset.tmode;
        if (state.tafsirMode === 'page') {
          const surah = getSurahForPage(state.tafsirPage);
          state.tafsirSurah = surah.n;
        } else {
          const firstPage = (SURAHS.find(s => s.n === state.tafsirSurah) || {}).p;
          if (firstPage) state.tafsirPage = firstPage;
        }
        renderTafsir();
      });
    });

    const prevPage = $('tafsirPrevPage');
    const nextPage = $('tafsirNextPage');
    if (prevPage) prevPage.addEventListener('click', () => {
      state.tafsirPage = clamp(state.tafsirPage - 1, 1, TOTAL_PAGES);
      state.tafsirSurah = getSurahForPage(state.tafsirPage).n;
      renderTafsir();
    });
    if (nextPage) nextPage.addEventListener('click', () => {
      state.tafsirPage = clamp(state.tafsirPage + 1, 1, TOTAL_PAGES);
      state.tafsirSurah = getSurahForPage(state.tafsirPage).n;
      renderTafsir();
    });
    const openMushaf = $('tafsirOpenMushaf');
    if (openMushaf) openMushaf.addEventListener('click', () => {
      goToPage(state.tafsirPage);
      setView('mushaf');
    });

    const prevSurah = $('tafsirPrevSurah');
    const nextSurah = $('tafsirNextSurah');
    if (prevSurah) prevSurah.addEventListener('click', () => {
      state.tafsirSurah = clamp(state.tafsirSurah - 1, 1, SURAHS.length);
      const s = getSurahByNumber(state.tafsirSurah);
      if (s) state.tafsirPage = s.p;
      renderTafsir();
    });
    if (nextSurah) nextSurah.addEventListener('click', () => {
      state.tafsirSurah = clamp(state.tafsirSurah + 1, 1, SURAHS.length);
      const s = getSurahByNumber(state.tafsirSurah);
      if (s) state.tafsirPage = s.p;
      renderTafsir();
    });
  }

  // ---------- Calendar (Hijri / Gregorian) + Sunnah fasting ----------
  const HIJRI_MONTHS = ['محرم','صفر','ربيع الأول','ربيع الآخر','جمادى الأولى','جمادى الآخرة','رجب','شعبان','رمضان','شوال','ذو القعدة','ذو الحجة'];
  const GREG_MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  const WEEKDAYS_AR = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
  const HIJRI_SPECIAL = {
    '1-1':'رأس السنة الهجرية',
    '1-10':'يوم عاشوراء (صيامه يكفّر السنة الماضية)',
    '1-9':'تاسوعاء (يُستحب صيامه مع عاشوراء)',
    '3-12':'المولد النبوي الشريف (على خلاف في إثباته)',
    '7-27':'الإسراء والمعراج (على خلاف في تعيينه)',
    '8-15':'نصف شعبان (ليلة تُذكر بفضل قيامها)',
    '9-1':'أول أيام رمضان',
    '9-21':'من ليالي العشر الأواخر (تحرّي ليلة القدر)',
    '9-23':'من ليالي العشر الأواخر (تحرّي ليلة القدر)',
    '9-25':'من ليالي العشر الأواخر (تحرّي ليلة القدر)',
    '9-27':'من ليالي العشر الأواخر (تحرّي ليلة القدر)',
    '9-29':'من ليالي العشر الأواخر (تحرّي ليلة القدر)',
    '10-1':'عيد الفطر (لا يُصام)',
    '10-2':'من أيام التشريق (عيد)',
    '10-3':'من أيام التشريق (عيد)',
    '12-9':'يوم عرفة (صيامه لغير الحاج يكفّر سنتين)',
    '12-10':'عيد الأضحى (لا يُصام)',
    '12-11':'من أيام التشريق (لا يُصام)',
    '12-12':'من أيام التشريق (لا يُصام)',
    '12-13':'من أيام التشريق (لا يُصام)'
  };

  const calState = {
    monthOffset: 0,
    baseDate: new Date(),
    selectedDate: new Date(),
    cache: {},
  };

  function ymd(d) {
    const x = new Date(d);
    const y = x.getFullYear();
    const m = String(x.getMonth() + 1).padStart(2,'0');
    const da = String(x.getDate()).padStart(2,'0');
    return `${da}-${m}-${y}`;
  }
  function dmyFromYmd(dmy) { // dd-mm-yyyy -> Date
    const [dd,mm,yy] = String(dmy).split('-').map(Number);
    return new Date(yy, (mm||1)-1, dd||1);
  }
  function fmtGregLong(d) {
    try { return new Intl.DateTimeFormat('ar-EG', { weekday:'long', year:'numeric', month:'long', day:'numeric' }).format(d); }
    catch { return d.toLocaleDateString('ar-EG'); }
  }
  function fmtGregShort(d) {
    return `${toArabicDigits(d.getDate())} ${GREG_MONTHS[d.getMonth()]} ${toArabicDigits(d.getFullYear())}`;
  }

  function hijriInfoFromAladhan(h) {
    if (!h) return null;
    const day = int(h.day, 0);
    const month = int(h.month && h.month.number, 0);
    const year = int(h.year, 0);
    const monthName = (h.month && (h.month.ar || h.month.en)) || HIJRI_MONTHS[(month||1)-1] || '';
    const weekday = (h.weekday && (h.weekday.ar || h.weekday.en)) || '';
    const designation = (h.designation && h.designation.abbreviated) || 'هـ';
    return { day, month, year, monthName, weekday, designation, raw: h };
  }

  async function fetchGregorianToHijri(dateObj) {
    const key = ymd(dateObj);
    if (calState.cache[key]) return calState.cache[key];
    const url = `https://api.aladhan.com/v1/gToH/${key}`;
    const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    if (json.code !== 200 || !json.data) throw new Error('bad response');
    const info = hijriInfoFromAladhan(json.data.hijri);
    calState.cache[key] = info;
    // persist small cache
    try {
      const store = loadJSON('bj_hijri_cache', {});
      store[key] = info;
      const keys = Object.keys(store);
      if (keys.length > 120) keys.slice(0, keys.length - 120).forEach(k => delete store[k]);
      saveJSON('bj_hijri_cache', store);
    } catch (_) {}
    return info;
  }

  function getHijriCached(dateObj) {
    const key = ymd(dateObj);
    if (calState.cache[key]) return calState.cache[key];
    const store = loadJSON('bj_hijri_cache', {});
    if (store[key]) { calState.cache[key] = store[key]; return store[key]; }
    return null;
  }

  async function fetchHijriMonth(gregMonth, gregYear) {
    // gregMonth: 1-12
    const cacheKey = `m_${gregMonth}_${gregYear}`;
    const monthStore = loadJSON('bj_hijri_month_cache', {});
    if (monthStore[cacheKey]) return monthStore[cacheKey];
    const url = `https://api.aladhan.com/v1/gToHCalendar/${gregMonth}/${gregYear}`;
    const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    if (json.code !== 200 || !Array.isArray(json.data)) throw new Error('bad response');
    const map = {};
    for (const item of json.data) {
      const g = item.gregorian && item.gregorian.date; // DD-MM-YYYY
      const info = hijriInfoFromAladhan(item.hijri);
      if (g && info) {
        map[g] = info;
        calState.cache[g] = info;
      }
    }
    monthStore[cacheKey] = map;
    // keep cache bounded
    const keys = Object.keys(monthStore);
    if (keys.length > 24) keys.slice(0, keys.length - 24).forEach(k => delete monthStore[k]);
    saveJSON('bj_hijri_month_cache', monthStore);
    // also merge into day cache
    try {
      const store = loadJSON('bj_hijri_cache', {});
      Object.assign(store, map);
      const dkeys = Object.keys(store);
      if (dkeys.length > 400) dkeys.slice(0, dkeys.length - 400).forEach(k => delete store[k]);
      saveJSON('bj_hijri_cache', store);
    } catch (_) {}
    return map;
  }

  async function ensureHijriForMonth(year, monthIndex) {
    // monthIndex 0-11
    const gregMonth = monthIndex + 1;
    const monthStore = loadJSON('bj_hijri_month_cache', {});
    const cacheKey = `m_${gregMonth}_${year}`;
    if (monthStore[cacheKey]) {
      const map = monthStore[cacheKey];
      for (const k of Object.keys(map)) calState.cache[k] = map[k];
      return;
    }
    try {
      await fetchHijriMonth(gregMonth, year);
      return;
    } catch (e) {
      console.warn('Month hijri fetch failed, fallback to per-day', e);
    }
    // fallback: per-day
    const { days } = getMonthDates(year, monthIndex);
    const missing = days.filter(d => !getHijriCached(d));
    for (let i = 0; i < missing.length; i += 6) {
      const batch = missing.slice(i, i + 6);
      await Promise.all(batch.map(d => fetchGregorianToHijri(d).catch(() => null)));
    }
  }

  function getFastingInfo(dateObj, hijri) {
    const reasons = [];
    const tags = [];
    const wd = dateObj.getDay(); // 0 Sun ... 4 Thu, 5 Fri
    const gDay = dateObj.getDate();
    const key = hijri ? `${hijri.month}-${hijri.day}` : '';

    if (wd === 1) { reasons.push('صيام يوم الاثنين (سنة)'); tags.push('fasting'); }
    if (wd === 4) { reasons.push('صيام يوم الخميس (سنة)'); tags.push('fasting'); }
    if (hijri && [13,14,15].includes(hijri.day)) {
      reasons.push('الأيام البيض (١٣-١٤-١٥ من الشهر الهجري)');
      tags.push('fasting','white');
    }
    if (hijri && hijri.month === 10 && hijri.day >= 2 && hijri.day <= 7) {
      reasons.push('ستة أيام من شوال (مستحب)');
      tags.push('fasting');
    }
    if (hijri && hijri.month === 1 && hijri.day === 9) { reasons.push('تاسوعاء (مستحب)'); tags.push('fasting'); }
    if (hijri && hijri.month === 1 && hijri.day === 10) { reasons.push('عاشوراء (سنة مؤكدة)'); tags.push('fasting','special'); }
    if (hijri && hijri.month === 12 && hijri.day === 9) { reasons.push('يوم عرفة لغير الحاج (سنة مؤكدة)'); tags.push('fasting','special'); }
    if (hijri && hijri.month === 12 && hijri.day >= 1 && hijri.day <= 9) { reasons.push('من عشر ذي الحجة (أيام فاضلة، يُستحب الصيام)'); tags.push('special'); if (![9].includes(hijri.day)) tags.push('fasting'); }
    if (hijri && hijri.month === 9) { reasons.push('شهر رمضان (فرض)'); tags.push('special'); }
    if (hijri && [10,12].includes(hijri.month)) {
      if (hijri.month === 10 && hijri.day === 1) { reasons.length = 0; tags.length = 0; reasons.push('عيد الفطر (يحرم صيامه)'); tags.push('special'); }
      if (hijri.month === 12 && hijri.day === 10) { reasons.length = 0; tags.length = 0; reasons.push('عيد الأضحى (يحرم صيامه)'); tags.push('special'); }
      if (hijri.month === 12 && hijri.day >= 11 && hijri.day <= 13) { reasons.length = 0; tags.length = 0; reasons.push('أيام التشريق (لا يُصام)'); tags.push('special'); }
    }
    if (hijri && HIJRI_SPECIAL[key]) {
      const sp = HIJRI_SPECIAL[key];
      if (!reasons.includes(sp) && !reasons.some(r => r.indexOf(sp) !== -1)) {
        // avoid duplicate when already added
        const exists = reasons.some(r => sp.indexOf(r) !== -1 || r.indexOf(sp) !== -1);
        if (!exists) { reasons.push(sp); tags.push('special'); }
      }
    }
    if (wd === 5) { tags.push('friday'); }

    // dedupe
    const uniq = Array.from(new Set(reasons));
    const uniqTags = Array.from(new Set(tags));
    const isForbidden = hijri && ((hijri.month === 10 && hijri.day === 1) || (hijri.month === 12 && hijri.day >= 10 && hijri.day <= 13));
    const isFastingRecommended = uniqTags.includes('fasting') && !isForbidden && !(hijri && hijri.month === 9); // Ramadan is obligatory, not "recommended" badge
    return { reasons: uniq, tags: uniqTags, isForbidden, isFastingRecommended };
  }

  function getMonthDates(year, monthIndex) {
    const first = new Date(year, monthIndex, 1);
    const last = new Date(year, monthIndex + 1, 0);
    const days = [];
    for (let d = 1; d <= last.getDate(); d++) days.push(new Date(year, monthIndex, d));
    return { first, last, days };
  }

  async function renderCalendar() {
    const grid = $('calendarGrid');
    const title = $('calMonthTitle');
    const eventsList = $('calendarEventsList');
    const dayDetails = $('calendarDayDetails');
    if (!grid) return;

    const base = new Date();
    const view = new Date(base.getFullYear(), base.getMonth() + calState.monthOffset, 1);
    const { first, last, days } = getMonthDates(view.getFullYear(), view.getMonth());

    title.textContent = GREG_MONTHS[view.getMonth()] + ' ' + toArabicDigits(view.getFullYear()) + ' م';

    // show loading state lightly
    grid.innerHTML = '<div class="calendar-loading">جارٍ تحميل التقويم...</div>';
    if (eventsList) eventsList.innerHTML = '<div class="calendar-loading">جارٍ تحميل المناسبات...</div>';

    // ensure hijri for visible days + neighbors for display context
    const today = new Date(); today.setHours(0,0,0,0);
    try {
      await ensureHijriForDates(days);
    } catch (e) {
      console.warn('Hijri fetch failed', e);
    }

    // update today's cards
    renderCalendarToday().catch(()=>{});

    grid.innerHTML = '';
    const startPad = first.getDay(); // 0 Sun
    for (let i = 0; i < startPad; i++) {
      const pad = document.createElement('div');
      pad.className = 'cal-cell cal-cell-pad';
      grid.appendChild(pad);
    }

    const events = [];
    for (const d of days) {
      const h = getHijriCached(d);
      const info = getFastingInfo(d, h);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cal-cell';
      const isToday = d.getFullYear()===today.getFullYear() && d.getMonth()===today.getMonth() && d.getDate()===today.getDate();
      const isSelected = calState.selectedDate && d.getFullYear()===calState.selectedDate.getFullYear() && d.getMonth()===calState.selectedDate.getMonth() && d.getDate()===calState.selectedDate.getDate();
      if (isToday) cell.classList.add('is-today');
      if (isSelected) cell.classList.add('is-selected');
      if (info.tags.includes('fasting')) cell.classList.add('is-fasting');
      if (info.tags.includes('white')) cell.classList.add('is-white');
      if (info.tags.includes('friday')) cell.classList.add('is-friday');
      if (info.tags.includes('special')) cell.classList.add('is-special');

      const hijriText = h ? (toArabicDigits(h.day) + ' ' + (h.monthName || '')) : '—';
      cell.innerHTML = `
        <span class="cal-greg">${toArabicDigits(d.getDate())}</span>
        <span class="cal-hijri">${escapeHtml(hijriText)}</span>
        <span class="cal-dots">
          ${info.tags.includes('fasting') ? '<i class="legend-dot dot-fasting"></i>' : ''}
          ${info.tags.includes('white') ? '<i class="legend-dot dot-white"></i>' : ''}
          ${info.tags.includes('special') ? '<i class="legend-dot dot-special"></i>' : ''}
        </span>
      `;
      cell.addEventListener('click', () => {
        calState.selectedDate = new Date(d);
        renderCalendarDayDetails(d, h, info);
        qa('.cal-cell', grid).forEach(c => c.classList.remove('is-selected'));
        cell.classList.add('is-selected');
      });
      grid.appendChild(cell);

      if (info.reasons.length) {
        events.push({ date: new Date(d), hijri: h, info });
      }
    }

    // trailing pads to complete weeks (optional, for neat grid)
    const totalCells = startPad + days.length;
    const tail = (7 - (totalCells % 7)) % 7;
    for (let i = 0; i < tail; i++) {
      const pad = document.createElement('div');
      pad.className = 'cal-cell cal-cell-pad';
      grid.appendChild(pad);
    }

    renderCalendarEvents(events);
    // render selected day details
    const sel = calState.selectedDate || today;
    const selInMonth = (sel.getMonth() === view.getMonth() && sel.getFullYear() === view.getFullYear()) ? sel : first;
    calState.selectedDate = selInMonth;
    renderCalendarDayDetails(selInMonth, getHijriCached(selInMonth), getFastingInfo(selInMonth, getHijriCached(selInMonth)));
  }

  function renderCalendarDayDetails(dateObj, hijri, info) {
    const el = $('calendarDayDetails');
    if (!el) return;
    const h = hijri || getHijriCached(dateObj);
    const inf = info || getFastingInfo(dateObj, h);
    const hijriLine = h ? `${WEEKDAYS_AR[dateObj.getDay()]} ${toArabicDigits(h.day)} ${h.monthName} ${toArabicDigits(h.year)} ${h.designation || 'هـ'}` : 'التاريخ الهجري غير متاح (يتطلب اتصال بالإنترنت مرة واحدة)';
    const reasonHtml = inf.reasons.length
      ? '<ul class="cal-reasons">' + inf.reasons.map(r => `<li>${escapeHtml(r)}</li>`).join('') + '</ul>'
      : '<p class="muted">لا توجد مناسبة/سُنّة صيام خاصة لهذا اليوم (يمكن صيام النوافل عمومًا).</p>';
    el.innerHTML = `
      <div class="cal-detail-date">
        <div class="cal-detail-hijri">${escapeHtml(hijriLine)}</div>
        <div class="cal-detail-greg">${escapeHtml(fmtGregLong(dateObj))}</div>
      </div>
      <div class="cal-detail-block">
        <div class="cal-detail-block-title">الصيام والسنن</div>
        ${reasonHtml}
      </div>
    `;
  }

  function renderCalendarEvents(events) {
    const el = $('calendarEventsList');
    if (!el) return;
    if (!events.length) {
      el.innerHTML = '<p class="muted">لا توجد مناسبات مسجلة لهذا الشهر.</p>';
      return;
    }

    // Collect recurring and special events separately to avoid long repetitive lists
    const monThu = [];
    const whiteDays = [];
    const specials = [];
    const seen = new Set();

    for (const e of events) {
      const h = e.hijri;
      const dateLabel = `${toArabicDigits(e.date.getDate())} ${GREG_MONTHS[e.date.getMonth()]}${h ? ` (${toArabicDigits(h.day)} ${h.monthName})` : ''}`;
      for (const r of e.info.reasons) {
        const k = ymd(e.date) + '|' + r;
        if (seen.has(k)) continue;
        seen.add(k);
        const item = { date: e.date, hijri: h, reason: r, tags: e.info.tags, dateLabel };
        if (r.includes('صيام يوم الاثنين') || r.includes('صيام يوم الخميس')) monThu.push(item);
        else if (r.includes('الأيام البيض')) whiteDays.push(item);
        else specials.push(item);
      }
    }

    const rows = [];
    // Summaries for recurring sunnah
    if (monThu.length) {
      const days = monThu.map(x => toArabicDigits(x.date.getDate())).join('، ');
      rows.push({
        cls: 'ev-fast',
        dateLabel: 'كل اثنين وخميس',
        text: `صيام الإثنين والخميس (سنة) — الأيام في هذا الشهر: ${days}`
      });
    }
    if (whiteDays.length) {
      const days = whiteDays.map(x => toArabicDigits(x.date.getDate())).join('، ');
      rows.push({
        cls: 'ev-white',
        dateLabel: '١٣ - ١٤ - ١٥ هجريًا',
        text: `الأيام البيض (صيامها كصيام الدهر) — توافق: ${days}`
      });
    }

    // Special / specific events
    for (const s of specials) {
      const cls = s.tags.includes('special') ? 'ev-special' : (s.tags.includes('white') ? 'ev-white' : 'ev-fast');
      rows.push({ cls, dateLabel: s.dateLabel, text: s.reason });
    }

    // Sort special rows by date but keep summaries at top (they already are)
    const summaryCount = (monThu.length ? 1 : 0) + (whiteDays.length ? 1 : 0);
    const head = rows.slice(0, summaryCount);
    const tail = rows.slice(summaryCount).sort((a,b) => {
      // keep original order (already by date)
      return 0;
    });
    const finalRows = head.concat(tail);

    el.innerHTML = '<ul class="cal-events">' + finalRows.map(r => `
      <li class="cal-event ${r.cls}">
        <span class="cal-event-date">${escapeHtml(r.dateLabel)}</span>
        <span class="cal-event-text">${escapeHtml(r.text)}</span>
      </li>
    `).join('') + '</ul>';
  }

  async function renderCalendarToday() {
    const hijriEl = $('calHijri');
    const gregEl = $('calGreg');
    const noteEl = $('calTodayNote');
    if (!gregEl) return;
    const now = new Date();
    gregEl.textContent = fmtGregLong(now);
    let h = getHijriCached(now);
    if (!h) {
      try { h = await fetchGregorianToHijri(now); } catch (_) {}
    }
    if (h && hijriEl) {
      hijriEl.textContent = `${toArabicDigits(h.day)} ${h.monthName} ${toArabicDigits(h.year)} ${h.designation || 'هـ'}`;
      const info = getFastingInfo(now, h);
      if (noteEl) noteEl.textContent = info.reasons.length ? ('اليوم: ' + info.reasons.join(' • ')) : 'اليوم: لا توجد مناسبة صيام خاصة.';
    } else {
      if (hijriEl) hijriEl.textContent = 'التاريخ الهجري غير متاح حاليًا';
      if (noteEl) noteEl.textContent = 'فعّل الاتصال بالإنترنت لعرض التاريخ الهجري بدقة (يُحفظ بعد أول تحميل).';
    }
  }

  function bindCalendarEvents() {
    const prev = $('calPrevMonth');
    const next = $('calNextMonth');
    const todayBtn = $('calTodayBtn');
    if (prev) prev.addEventListener('click', () => { calState.monthOffset -= 1; renderCalendar(); });
    if (next) next.addEventListener('click', () => { calState.monthOffset += 1; renderCalendar(); });
    if (todayBtn) todayBtn.addEventListener('click', () => { calState.monthOffset = 0; calState.selectedDate = new Date(); renderCalendar(); });
  }

  // ---------- View switching ----------
  function setView(view) {
    state.view = view;
    localStorage.setItem('bj_view', view);
    qa('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + view));
    qa('[data-view]').forEach(btn => btn.classList.toggle('active', btn.dataset.view === view));
    // Show/hide bookmark button relevance (still useful on mushaf)
    $('bookmarkBtn').style.display = view === 'mushaf' ? '' : 'none';
    if (view === 'adhkar') {
      renderAdhkarList();
    }
    if (view === 'tafsir') {
      renderTafsir();
    }
    if (view === 'calendar') {
      renderCalendar();
    }
    if (view === 'prayer') {
      loadPrayerTimes(false);
    }
  }

  // ---------- Sidebar open/close ----------
  const sidebar = $('sidebar');
  const overlay = $('sidebarOverlay');
  function openSidebar() { sidebar.classList.add('open'); overlay.classList.add('open'); }
  function closeSidebar() { sidebar.classList.remove('open'); overlay.classList.remove('open'); }

  // ---------- Theme ----------
  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
    const icon = $('themeIcon');
    if (icon) {
      if (state.theme === 'dark') {
        icon.innerHTML = '<circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2v2.5M12 19.5V22M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2 12h2.5M19.5 12H22M4.2 19.8 6 18M18 6l1.8-1.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>';
      } else {
        icon.innerHTML = '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 1 0 9.8 9.8z" fill="none" stroke="currentColor" stroke-width="1.8"/>';
      }
    }
    const darkToggle = $('darkModeToggle');
    if (darkToggle) darkToggle.checked = state.theme === 'dark';
  }
  function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('bj_theme', state.theme);
    applyTheme();
  }

  // ---------- Settings / Goto modals ----------
  function openModal(id) { $(id).classList.add('open'); }
  function closeModal(id) { $(id).classList.remove('open'); }

  function bindModal(overlayId, closeBtnId) {
    $(closeBtnId).addEventListener('click', () => closeModal(overlayId));
    $(overlayId).addEventListener('click', (e) => { if (e.target === $(overlayId)) closeModal(overlayId); });
  }

  // ---------- Goto ----------
  function buildGotoSurahSelect() {
    const sel = $('gotoSurahSelect');
    sel.innerHTML = '<option value="">— اختر سورة —</option>';
    SURAHS.forEach(s => {
      const opt = document.createElement('option');
      opt.value = String(s.p);
      opt.textContent = toArabicDigits(s.n) + '. ' + s.name + ' (ص ' + toArabicDigits(s.p) + ')';
      sel.appendChild(opt);
    });
    sel.addEventListener('change', () => {
      if (sel.value) $('gotoPageInput').value = sel.value;
    });
  }

  // ---------- Wire up events ----------
  function bindEvents() {
    $('menuBtn').addEventListener('click', openSidebar);
    $('sidebarClose').addEventListener('click', closeSidebar);
    overlay.addEventListener('click', closeSidebar);

    // nav
    qa('[data-view]').forEach(btn => btn.addEventListener('click', () => setView(btn.dataset.view)));

    // page nav
    $('prevPage').addEventListener('click', () => goToPage(state.page + 1)); // Arabic mushaf: next is right, previous is left; but easier: prev = page+1 (forward in reading)? 
    // Wait - in Arabic/RTL mushaf, you read right-to-left. "Next" page in reading (higher number) is to the LEFT.
    // Our buttons: prevPage is on the RIGHT (visually first in RTL grid) -> should go to next page number (page+1)? 
    // Let's think: standard mushaf: swipe left to go forward (higher page). The right arrow means "go forward".
    // So right button (prevPage id but positioned right) -> page + 1
    // left button (nextPage) -> page - 1
    // We'll fix naming by behavior:
    $('nextPage').addEventListener('click', () => goToPage(state.page - 1));

    // but we need to correct the labels mentally: in our layout prevPage is right side, nextPage is left.
    // In RTL reading: going "forward" (next content) means page number increases, which is physically turning to the left page.
    // So the RIGHT-side button should take you to page+1 (forward). LEFT-side to page-1.
    // Our IDs are confusing; let's just set them correctly:
    // Actually: prevPage is placed as first in grid (right in RTL) - labeled "التالي" in HTML = next/forward
    // nextPage is placed last (left in RTL) - labeled "السابق" = previous/back
    // So prevPage click should do +1, nextPage should do -1. That's what we did.

    pageSlider.addEventListener('input', (e) => goToPage(e.target.value));
    pageInput.addEventListener('change', (e) => goToPage(e.target.value));
    pageInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') goToPage(e.target.value); });

    // bookmark
    bookmarkBtn.addEventListener('click', toggleBookmark);

    // theme
    $('themeBtn').addEventListener('click', toggleTheme);

    // settings
    $('settingsBtn').addEventListener('click', () => openModal('settingsModal'));
    bindModal('settingsModal', 'closeSettings');
    $('darkModeToggle').addEventListener('change', (e) => {
      state.theme = e.target.checked ? 'dark' : 'light';
      localStorage.setItem('bj_theme', state.theme);
      applyTheme();
    });
    $('fontUp').addEventListener('click', () => {
      state.fontScale = clamp(state.fontScale + 5, 70, 150);
      localStorage.setItem('bj_fontScale', String(state.fontScale));
      applyFontScale();
    });
    $('fontDown').addEventListener('click', () => {
      state.fontScale = clamp(state.fontScale - 5, 70, 150);
      localStorage.setItem('bj_fontScale', String(state.fontScale));
      applyFontScale();
    });
    $('frameToggle').addEventListener('change', (e) => {
      state.showFrame = e.target.checked;
      localStorage.setItem('bj_frame', state.showFrame ? '1' : '0');
      applyFrame();
    });

    // goto
    $('gotoBtn').addEventListener('click', () => {
      $('gotoPageInput').value = String(state.page);
      openModal('gotoModal');
    });
    bindModal('gotoModal', 'closeGoto');
    $('gotoGo').addEventListener('click', () => {
      goToPage($('gotoPageInput').value);
      closeModal('gotoModal');
    });
    $('gotoPageInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { goToPage($('gotoPageInput').value); closeModal('gotoModal'); }
    });

    // sidebar tabs
    qa('.side-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        const name = tab.dataset.stab;
        qa('.side-tab').forEach(t => t.classList.toggle('active', t === tab));
        qa('.side-panel').forEach(p => p.classList.toggle('active', p.id === 'stab-' + name));
        state.sideTab = name;
      });
    });

    // search
    $('surahSearch').addEventListener('input', (e) => buildSurahList(e.target.value));

    // keyboard nav
    document.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return;
      if (state.view !== 'mushaf') return;
      if (e.key === 'ArrowLeft') { goToPage(state.page - 1); } // left arrow = previous page number
      if (e.key === 'ArrowRight') { goToPage(state.page + 1); } // right arrow = next page number
      if (e.key === 'PageDown') { e.preventDefault(); goToPage(state.page + 1); }
      if (e.key === 'PageUp') { e.preventDefault(); goToPage(state.page - 1); }
    });

    // window resize -> rescale font
    let resizeTimer;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(applyFontScale, 120);
    });
  }

  function applyFrame() {
    const frame = $('mushafFrame');
    frame.classList.toggle('no-frame', !state.showFrame);
    const toggle = $('frameToggle');
    if (toggle) toggle.checked = state.showFrame;
  }

  // ---------- Init ----------
  function init() {
    applyTheme();
    applyFrame();
    buildSurahList();
    buildJuzList();
    renderBookmarks();
    buildAdhkarCats();
    renderAdhkarList();
    buildTafsirSurahSelect();
    buildGotoSurahSelect();
    bindEvents();
    bindTafsirEvents();
    bindCalendarEvents();
    bindPrayerEvents();

    // restore view
    const allowedViews = ['mushaf','adhkar','tafsir','calendar','prayer'];
    setView(allowedViews.includes(state.view) ? state.view : 'mushaf');

    // initial render
    renderPage(state.page);

    // set font size label
    $('fontSizeVal').textContent = state.fontScale + '%';
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }



  // ---------- Prayer Times ----------
  const PRAYER_NAMES = [
    { key: 'Fajr',    name: 'الفجر',    icon: '🌄' },
    { key: 'Sunrise', name: 'الشروق',   icon: '🌅' },
    { key: 'Dhuhr',   name: 'الظهر',    icon: '☀️' },
    { key: 'Asr',     name: 'العصر',    icon: '🌤️' },
    { key: 'Maghrib', name: 'المغرب',   icon: '🌇' },
    { key: 'Isha',    name: 'العشاء',   icon: '🌙' },
  ];

  const ADHAN_SOUNDS = {
    Fajr:    'assets/audio/adhan/fajr.mp3',
    Sunrise: 'assets/audio/adhan/sunrise.mp3',
    Dhuhr:   'assets/audio/adhan/dhuhr.mp3',
    Asr:     'assets/audio/adhan/asr.mp3',
    Maghrib: 'assets/audio/adhan/maghrib.mp3',
    Isha:    'assets/audio/adhan/isha.mp3',
  };

  let prayerTimer = null;
  let adhanAudio = null;
  let adhanWarned = false;

  function getPrayerSettings() {
    return {
      lat: parseFloat(localStorage.getItem('bj_lat') || ''),
      lon: parseFloat(localStorage.getItem('bj_lon') || ''),
      city: localStorage.getItem('bj_city') || '',
      method: localStorage.getItem('bj_prayer_method') || '5',
    };
  }
  function savePrayerSettings(s) {
    if (s.lat != null && !Number.isNaN(s.lat)) localStorage.setItem('bj_lat', String(s.lat));
    if (s.lon != null && !Number.isNaN(s.lon)) localStorage.setItem('bj_lon', String(s.lon));
    if (s.city != null) localStorage.setItem('bj_city', String(s.city));
    if (s.method != null) localStorage.setItem('bj_prayer_method', String(s.method));
  }

  function getAdhanSettings() {
    return {
      voice: localStorage.getItem('bj_adhan_voice') === '1',
      notify: localStorage.getItem('bj_adhan_notify') === '1',
    };
  }
  function saveAdhanSettings(s) {
    if (s.voice != null) localStorage.setItem('bj_adhan_voice', s.voice ? '1' : '0');
    if (s.notify != null) localStorage.setItem('bj_adhan_notify', s.notify ? '1' : '0');
  }
  function getAdhanPlayed() { return loadJSON('bj_adhan_played', {}); }
  function markAdhanPlayed(id) {
    const m = getAdhanPlayed();
    m[id] = Date.now();
    const now = Date.now();
    for (const k of Object.keys(m)) { if (now - Number(m[k] || 0) > 48 * 3600 * 1000) delete m[k]; }
    saveJSON('bj_adhan_played', m);
  }

  async function playAdhanAlert(key, opts) {
    const o = opts || {};
    const p = PRAYER_NAMES.find(x => x.key === key);
    const src = ADHAN_SOUNDS[key];
    if (!p || !src) return false;
    if (!adhanAudio) { adhanAudio = new Audio(); adhanAudio.preload = 'auto'; }
    try {
      adhanAudio.pause();
      adhanAudio.currentTime = 0;
      adhanAudio.src = src;
      await adhanAudio.play();
      return true;
    } catch (err) {
      console.warn('Adhan audio play failed', err);
      if (!o.silent && !adhanWarned) {
        adhanWarned = true;
        const note = $('prayerNote');
        if (note) note.textContent = 'تعذّر تشغيل صوت التنبيه تلقائيًا. اضغط زر "تجربة الصوت" مرة للسماح بالتشغيل.';
      }
      return false;
    }
  }

  function maybeNotifyPrayer(name, msLeft) {
    if (!('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    try {
      const sec = Math.max(0, Math.round(msLeft / 1000));
      new Notification('تنبيه الصلاة', { body: 'اقترب موعد صلاة ' + name + ' خلال ' + sec + ' ثوانٍ' });
    } catch (_) {}
  }

  function cleanTime(t) {
    // API returns "04:32 (EET)" sometimes
    return String(t || '').split(' ')[0].slice(0,5);
  }

  function fmtCountdown(ms) {
    if (ms < 0) ms = 0;
    const total = Math.floor(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return String(h).padStart(2,'0') + ':' + String(m).padStart(2,'0') + ':' + String(s).padStart(2,'0');
  }

  function renderPrayerGrid(timings, nextKey) {
    const grid = $('prayerGrid');
    grid.innerHTML = '';
    PRAYER_NAMES.forEach(p => {
      const t = cleanTime((timings || {})[p.key] || '--:--');
      const active = p.key === nextKey;
      const el = document.createElement('div');
      el.className = 'prayer-item' + (active ? ' active' : '');
      el.innerHTML = `
        <span class="prayer-item-badge">القادمة</span>
        <span class="prayer-item-icon">${p.icon}</span>
        <div class="prayer-item-name">${p.name}</div>
        <div class="prayer-item-time">${t}</div>
      `;
      grid.appendChild(el);
    });
  }

  function updateNextPrayer(timings) {
    if (prayerTimer) { clearInterval(prayerTimer); prayerTimer = null; }
    const now = new Date();
    const todayStr = now.toISOString().slice(0,10);
    let next = null;
    let nextDate = null;

    // Build today's schedule for countdown + pre-adhan alerts
    const schedule = [];
    for (const p of PRAYER_NAMES) {
      const t = cleanTime(timings[p.key]);
      if (!t) continue;
      const dt = new Date(todayStr + 'T' + t + ':00');
      schedule.push({ key: p.key, name: p.name, time: t, date: dt });
      if (dt > now && (!nextDate || dt < nextDate)) {
        next = p; nextDate = dt;
      }
    }

    // if none left, next is tomorrow Fajr
    if (!nextDate) {
      const t = cleanTime(timings['Fajr']);
      if (t) {
        const tomorrow = new Date(now); tomorrow.setDate(now.getDate() + 1);
        const ds = tomorrow.toISOString().slice(0,10);
        nextDate = new Date(ds + 'T' + t + ':00');
        next = PRAYER_NAMES.find(p => p.key === 'Fajr');
      }
    }

    renderPrayerGrid(timings, next ? next.key : null);

    const nameEl = $('nextPrayerName');
    const cdEl = $('nextPrayerCountdown');
    const timeEl = $('nextPrayerTime');
    if (!next || !nextDate) {
      nameEl.textContent = '—';
      cdEl.textContent = '--:--:--';
      timeEl.textContent = '';
      return;
    }
    nameEl.textContent = next.name;
    const nextTimeText = cleanTime((timings || {})[next.key] || '');
    timeEl.textContent = nextTimeText ? ('الوقت: ' + nextTimeText) : '';

    const tick = () => {
      const nowTick = new Date();
      const diff = nextDate - nowTick;

      // Pre-adhan alert: 5 seconds before each prayer time (while app is open)
      const settings = getAdhanSettings();
      if (settings.voice || settings.notify) {
        const played = getAdhanPlayed();
        for (const item of schedule) {
          const d = item.date - nowTick;
          if (d > 0 && d <= 5000) {
            const alertId = todayStr + '_' + item.key;
            if (!played[alertId]) {
              markAdhanPlayed(alertId);
              if (settings.voice) playAdhanAlert(item.key, { silent: true });
              if (settings.notify) maybeNotifyPrayer(item.name, d);
            }
          }
        }
      }

      if (diff <= 0) {
        cdEl.textContent = 'حان الآن';
        clearInterval(prayerTimer);
        prayerTimer = null;
        // refresh after a short delay so next prayer is recalculated
        setTimeout(() => loadPrayerTimes(false), 60000);
        return;
      }
      cdEl.textContent = fmtCountdown(diff);
    };
    tick();
    prayerTimer = setInterval(tick, 1000);
  }

  function showPrayerDate(meta) {
    const el = $('prayerDateLine');
    try {
      const now = new Date();
      const greg = new Intl.DateTimeFormat('ar-EG', { weekday:'long', year:'numeric', month:'long', day:'numeric' }).format(now);
      let hijri = '';
      if (meta && meta.hijri) {
        const h = meta.hijri;
        hijri = ' — ' + (h.day || '') + ' ' + ((h.month && h.month.ar) || '') + ' ' + (h.year || '') + ' هـ';
      }
      el.textContent = greg + hijri;
    } catch (e) {
      el.textContent = new Date().toLocaleDateString('ar-EG');
    }
  }

  async function fetchPrayerTimes(lat, lon, method) {
    const d = new Date();
    const dd = String(d.getDate()).padStart(2,'0');
    const mm = String(d.getMonth()+1).padStart(2,'0');
    const yyyy = d.getFullYear();
    const dateStr = `${dd}-${mm}-${yyyy}`;
    const url = `https://api.aladhan.com/v1/timings/${dateStr}?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&method=${encodeURIComponent(method)}`;
    const res = await fetch(url, { method: 'GET', headers: { 'Accept': 'application/json' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    if (json.code !== 200 || !json.data) throw new Error('bad response');
    return json.data;
  }

  async function fetchPrayerTimesByCity(city, country, method) {
    const d = new Date();
    const dd = String(d.getDate()).padStart(2,'0');
    const mm = String(d.getMonth()+1).padStart(2,'0');
    const yyyy = d.getFullYear();
    const dateStr = `${dd}-${mm}-${yyyy}`;
    const url = `https://api.aladhan.com/v1/timingsByCity/${dateStr}?city=${encodeURIComponent(city)}&country=${encodeURIComponent(country)}&method=${encodeURIComponent(method)}`;
    const res = await fetch(url, { method: 'GET', headers: { 'Accept': 'application/json' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    if (json.code !== 200 || !json.data) throw new Error('bad response');
    return json.data;
  }

  async function reverseGeocodeName(lat, lon) {
    // Best-effort only; ignore failures.
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&accept-language=ar`;
      const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
      if (!res.ok) return null;
      const j = await res.json();
      const a = j.address || {};
      return a.city || a.town || a.village || a.state || a.county || j.name || null;
    } catch { return null; }
  }

  async function detectLocationByIP() {
    // Fallback when browser geolocation is unavailable/denied (works if internet is available)
    const endpoints = [
      'https://ipwho.is/?lang=ar',
      'https://ipapi.co/json/'
    ];
    for (const url of endpoints) {
      try {
        const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
        if (!res.ok) continue;
        const j = await res.json();
        // ipwho.is format
        if (j && j.success === true && Number.isFinite(Number(j.latitude)) && Number.isFinite(Number(j.longitude))) {
          return { lat: Number(j.latitude), lon: Number(j.longitude), city: j.city || j.region || j.country || 'موقعي (تقريبي)', country: j.country || '' };
        }
        // ipapi.co format
        if (j && Number.isFinite(Number(j.latitude)) && Number.isFinite(Number(j.longitude))) {
          return { lat: Number(j.latitude), lon: Number(j.longitude), city: j.city || j.region || j.country_name || 'موقعي (تقريبي)', country: j.country_name || '' };
        }
      } catch (_) { /* try next */ }
    }
    return null;
  }

  async function loadPrayerTimes(forceDetect) {
    const settings = getPrayerSettings();
    const methodSel = $('prayerMethod');
    const method = (methodSel && methodSel.value) ? methodSel.value : (settings.method || '5');
    if (methodSel) methodSel.value = method;
    savePrayerSettings({ method });

    let lat = settings.lat;
    let lon = settings.lon;
    let city = settings.city;
    let country = localStorage.getItem('bj_country') || '';
    let mode = localStorage.getItem('bj_loc_mode') || (Number.isFinite(lat) && Number.isFinite(lon) ? 'coords' : 'city');

    const hasCoords = Number.isFinite(lat) && Number.isFinite(lon);
    const hasCity = !!(city && String(city).trim());

    if (!hasCoords && !hasCity) {
      // default to Cairo so section is useful
      lat = 30.0444; lon = 31.2357; city = 'القاهرة (افتراضي)'; country = 'Egypt'; mode = 'coords';
      savePrayerSettings({ lat, lon, city });
      localStorage.setItem('bj_country', country);
      localStorage.setItem('bj_loc_mode', mode);
    }

    // Always show the selected location immediately (even if fetch fails)
    if (Number.isFinite(Number(lat)) && Number.isFinite(Number(lon))) {
      $('prayerLocationName').textContent = city || 'موقع محدد';
      $('prayerLocationSub').textContent = `خط العرض: ${Number(lat).toFixed(4)} — خط الطول: ${Number(lon).toFixed(4)}`;
    } else {
      $('prayerLocationName').textContent = city || 'مدينة محددة';
      $('prayerLocationSub').textContent = country ? ('الدولة: ' + country) : 'تم التحديد باسم المدينة';
    }
    $('prayerNote').textContent = 'جارٍ تحميل المواقيت...';
    showPrayerDate(null);

    try {
      let data;
      if (mode === 'city' && hasCity && !(Number.isFinite(Number(lat)) && Number.isFinite(Number(lon)))) {
        data = await fetchPrayerTimesByCity(city, country || 'Egypt', method);
      } else {
        data = await fetchPrayerTimes(lat, lon, method);
      }
      const timings = data.timings || {};
      showPrayerDate(data.date);
      updateNextPrayer(timings);

      // Keep coordinates from API meta when available (helps consistency)
      if (data && data.meta) {
        const mlat = parseFloat(data.meta.latitude);
        const mlon = parseFloat(data.meta.longitude);
        if (Number.isFinite(mlat) && Number.isFinite(mlon)) {
          lat = mlat; lon = mlon;
          savePrayerSettings({ lat, lon, city: city || '' });
        }
      }

      const tz = (data.meta && data.meta.timezone) ? ` — المنطقة الزمنية: ${data.meta.timezone}` : '';
      $('prayerNote').textContent = 'تم تحديث المواقيت بنجاح وفق الموقع وطريقة الحساب المختارة.' + tz;
      localStorage.setItem('bj_prayer_cache', JSON.stringify({ timings, date: data.date, ts: Date.now(), lat, lon, method, city, country, mode }));
    } catch (err) {
      console.warn('Prayer times error', err);
      const cache = loadJSON('bj_prayer_cache', null);
      if (cache && cache.timings) {
        showPrayerDate(cache.date);
        updateNextPrayer(cache.timings);
        $('prayerNote').textContent = 'تعذّر تحميل المواقيت من الإنترنت الآن. تم عرض آخر مواقيت محفوظة (الموقع محفوظ ويمكنك إعادة المحاولة).';
      } else {
        renderPrayerGrid({}, null);
        $('nextPrayerName').textContent = '—';
        $('nextPrayerCountdown').textContent = '--:--:--';
        $('nextPrayerTime').textContent = '';
        $('prayerNote').textContent = 'تعذّر جلب المواقيت. تأكد من اتصال الإنترنت ثم اضغط "تحديد موقعي" أو "إدخال يدوي" مرة أخرى. (تم حفظ الموقع إن أدخلته)';
      }
    }
  }

  function detectLocation() {
    const note = $('prayerNote');
    const isLocalFile = location.protocol === 'file:';

    // Preferred: browser geolocation when in secure context
    const tryBrowserGeo = () => new Promise((resolve) => {
      if (!navigator.geolocation) return resolve({ ok: false, reason: 'unsupported' });
      if (!window.isSecureContext && isLocalFile) return resolve({ ok: false, reason: 'insecure_file' });
      note.textContent = 'جارٍ تحديد موقعك... يرجى السماح بالوصول للموقع من المتصفح.';
      navigator.geolocation.getCurrentPosition(async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        let city = localStorage.getItem('bj_city') || 'موقعي الحالي';
        const name = await reverseGeocodeName(lat, lon);
        if (name) city = name;
        savePrayerSettings({ lat, lon, city });
        localStorage.setItem('bj_loc_mode', 'coords');
        localStorage.removeItem('bj_country');
        resolve({ ok: true });
      }, (err) => {
        resolve({ ok: false, reason: 'geo_error', err });
      }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 300000 });
    });

    (async () => {
      const r = await tryBrowserGeo();
      if (r.ok) {
        await loadPrayerTimes(false);
        return;
      }

      // Fallback to IP-based approximate location
      note.textContent = 'تعذّر تحديد الموقع بدقة من المتصفح، جارٍ محاولة تحديد الموقع التقريبي...';
      const ipLoc = await detectLocationByIP();
      if (ipLoc && Number.isFinite(ipLoc.lat) && Number.isFinite(ipLoc.lon)) {
        savePrayerSettings({ lat: ipLoc.lat, lon: ipLoc.lon, city: ipLoc.city || 'موقع تقريبي' });
        localStorage.setItem('bj_loc_mode', 'coords');
        if (ipLoc.country) localStorage.setItem('bj_country', ipLoc.country);
        await loadPrayerTimes(false);
        $('prayerNote').textContent = ($('prayerNote').textContent || '') + ' (تم تحديد الموقع بشكل تقريبي عبر الإنترنت)';
        return;
      }

      // Final fallback: open manual modal with clear reason
      if (r.reason === 'insecure_file') {
        note.textContent = 'تحديد الموقع التلقائي لا يعمل عند فتح الملف مباشرة (file://). استخدم اختيار مدينة أو أدخل الإحداثيات يدويًا (أو شغّل التطبيق عبر خادم محلي).';
      } else if (r.err && r.err.code === 1) {
        note.textContent = 'تم رفض إذن الموقع. يمكنك اختيار مدينة أو إدخال الإحداثيات يدويًا.';
      } else if (r.err && r.err.code === 2) {
        note.textContent = 'تعذّر الحصول على موقعك من الجهاز. يمكنك اختيار مدينة أو إدخال الإحداثيات يدويًا.';
      } else if (r.err && r.err.code === 3) {
        note.textContent = 'انتهت مهلة تحديد الموقع. يمكنك اختيار مدينة أو إدخال الإحداثيات يدويًا.';
      } else {
        note.textContent = 'تعذّر تحديد الموقع تلقائيًا. اختر مدينة أو أدخل الإحداثيات يدويًا.';
      }
      openModal('locationModal');
    })();
  }

  function bindPrayerEvents() {
    const detectBtn = $('detectLocationBtn');
    const manualBtn = $('manualLocationBtn');
    const closeLoc = $('closeLocation');
    const saveLoc = $('saveManualLocation');
    const methodSel = $('prayerMethod');
    const cityPreset = $('manualCityPreset');
    const voiceToggle = $('adhanVoiceEnabled');
    const notifyToggle = $('adhanNotifyEnabled');
    const testBtn = $('testAdhanSoundBtn');

    if (detectBtn) detectBtn.addEventListener('click', detectLocation);
    if (manualBtn) manualBtn.addEventListener('click', () => {
      const s = getPrayerSettings();
      if (Number.isFinite(s.lat)) $('manualLat').value = s.lat;
      if (Number.isFinite(s.lon)) $('manualLon').value = s.lon;
      $('manualCity').value = s.city || '';
      if (cityPreset) cityPreset.value = '';
      openModal('locationModal');
    });
    if (closeLoc) closeLoc.addEventListener('click', () => closeModal('locationModal'));
    const locOverlay = $('locationModal');
    if (locOverlay) locOverlay.addEventListener('click', (e) => { if (e.target === locOverlay) closeModal('locationModal'); });

    if (cityPreset) {
      cityPreset.addEventListener('change', () => {
        const v = cityPreset.value;
        if (!v) return;
        const parts = v.split(',');
        if (parts.length >= 4) {
          $('manualLat').value = parts[0];
          $('manualLon').value = parts[1];
          $('manualCity').value = parts[2];
          localStorage.setItem('bj_country', parts[3] || '');
        }
      });
    }

    if (saveLoc) saveLoc.addEventListener('click', async () => {
      const lat = parseFloat($('manualLat').value);
      const lon = parseFloat($('manualLon').value);
      const city = $('manualCity').value.trim() || 'موقع يدوي';
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        $('prayerNote').textContent = 'يرجى إدخال إحداثيات صحيحة أو اختيار مدينة من القائمة.';
        openModal('locationModal');
        return;
      }
      savePrayerSettings({ lat, lon, city });
      localStorage.setItem('bj_loc_mode', 'coords');
      // keep country if selected via preset; otherwise clear
      if (!cityPreset || !cityPreset.value) localStorage.removeItem('bj_country');
      closeModal('locationModal');
      await loadPrayerTimes(false);
    });

    if (methodSel) {
      methodSel.value = getPrayerSettings().method || '5';
      methodSel.addEventListener('change', () => {
        savePrayerSettings({ method: methodSel.value });
        loadPrayerTimes(false);
      });
    }

    const adhanSettings = getAdhanSettings();
    if (voiceToggle) {
      voiceToggle.checked = !!adhanSettings.voice;
      voiceToggle.addEventListener('change', async () => {
        saveAdhanSettings({ voice: voiceToggle.checked });
        if (voiceToggle.checked) {
          // User gesture: unlock audio playback
          const ok = await playAdhanAlert('Dhuhr', { silent: true });
          const note = $('prayerNote');
          if (note) note.textContent = ok
            ? 'تم تفعيل التنبيه الصوتي. سيتم تشغيل الصوت قبل كل صلاة بـ ٥ ثوانٍ أثناء فتح التطبيق.'
            : 'تم تفعيل التنبيه الصوتي، لكن المتصفح منع التشغيل التلقائي. اضغط "تجربة الصوت" للسماح بالصوت.';
        }
      });
    }
    if (notifyToggle) {
      notifyToggle.checked = !!adhanSettings.notify;
      notifyToggle.addEventListener('change', async () => {
        saveAdhanSettings({ notify: notifyToggle.checked });
        if (notifyToggle.checked && 'Notification' in window && Notification.permission === 'default') {
          try { await Notification.requestPermission(); } catch (_) {}
        }
      });
    }
    if (testBtn) {
      testBtn.addEventListener('click', async () => {
        // Pick next prayer sound for relevance, fallback to Dhuhr
        const nextName = ($('nextPrayerName') && $('nextPrayerName').textContent) || '';
        const next = PRAYER_NAMES.find(p => p.name === nextName) || PRAYER_NAMES.find(p => p.key === 'Dhuhr');
        const ok = await playAdhanAlert(next ? next.key : 'Dhuhr', { silent: false });
        const note = $('prayerNote');
        if (note) note.textContent = ok
          ? 'تم تشغيل صوت التنبيه بنجاح. سيتم التنبيه قبل الأذان بـ ٥ ثوانٍ (طالما التطبيق مفتوح).'
          : 'تعذّر تشغيل الصوت. تأكد من رفع صوت الجهاز والسماح للمتصفح بتشغيل الصوت.';
      });
    }
  }
})();
