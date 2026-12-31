(() => {
  'use strict';

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ======================= гирлянды ======================= */

  const garlandSvg = document.getElementById('garland');

  if (garlandSvg) {
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const BULB_COLORS = ['#1ed760', '#f3727f', '#ffa42b', '#539df5', '#ffd166', '#fdfdfd'];

    const svgEl = (name, attrs, parent) => {
      const node = document.createElementNS(SVG_NS, name);
      for (const key in attrs) node.setAttribute(key, attrs[key]);
      if (parent) parent.appendChild(node);
      return node;
    };

    let lastW = 0;
    let lastH = 0;
    let pending = 0;

    // Пересобираем SVG под текущий размер области: число провисов зависит от ширины,
    // а толщина провода, размер и свечение лампочек — от высоты.
    const buildGarland = () => {
      const rect = garlandSvg.getBoundingClientRect();
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (!w || !h || (w === lastW && h === lastH)) return;
      lastW = w;
      lastH = h;

      garlandSvg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      while (garlandSvg.firstChild) garlandSvg.removeChild(garlandSvg.firstChild);

      const defs = svgEl('defs', {}, garlandSvg);
      BULB_COLORS.forEach((color, i) => {
        const grad = svgEl('radialGradient', { id: 'garland-glow-' + i }, defs);
        svgEl('stop', { offset: '0%', 'stop-color': color, 'stop-opacity': '0.55' }, grad);
        svgEl('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': '0' }, grad);
      });

      const top = 2;
      const segs = Math.min(8, Math.max(2, Math.round(w / 230)));
      const segW = w / segs;
      const sag = (h - top) * 0.58;
      const bulbR = Math.max(3, Math.min(7, h * 0.068));
      const wireW = Math.max(1.1, Math.min(2.2, h * 0.02));
      const perSwag = Math.max(3, Math.min(6, Math.round(segW / 58)));

      const wire = svgEl('g', {
        fill: 'none',
        stroke: 'rgba(255, 255, 255, 0.5)',
        'stroke-width': wireW,
        'stroke-linecap': 'round'
      }, garlandSvg);
      const bulbLayer = svgEl('g', {}, garlandSvg);

      let idx = 0;
      for (let s = 0; s < segs; s++) {
        const x0 = s * segW;
        const x1 = (s + 1) * segW;
        const cx = (x0 + x1) / 2;
        const cy = top + sag * 2;

        svgEl('path', { d: 'M ' + x0 + ' ' + top + ' Q ' + cx + ' ' + cy + ' ' + x1 + ' ' + top }, wire);

        for (let j = 0; j < perSwag; j++) {
          const t = (j + 0.5) / perSwag;
          const mt = 1 - t;
          const bx = mt * mt * x0 + 2 * mt * t * cx + t * t * x1;
          const by = mt * mt * top + 2 * mt * t * cy + t * t * top;
          const ci = idx % BULB_COLORS.length;
          const color = BULB_COLORS[ci];
          const r = bulbR;
          const cyBulb = by + r * 1.35;

          const bulb = svgEl('g', {
            class: 'bulb',
            style: '--dur:' + (2.4 + (idx % 5) * 0.35).toFixed(2) + 's;--delay:-' + ((idx * 0.47) % 3.2).toFixed(2) + 's'
          }, bulbLayer);

          // короткий шнурок-патрон от провода к лампочке
          svgEl('line', {
            x1: bx, y1: by, x2: bx, y2: by + r * 0.65,
            stroke: 'rgba(255, 255, 255, 0.5)',
            'stroke-width': wireW * 0.9,
            'stroke-linecap': 'round'
          }, bulb);
          // свечение
          svgEl('circle', { cx: bx, cy: cyBulb, r: r * 3.1, fill: 'url(#garland-glow-' + ci + ')' }, bulb);
          // сама лампочка
          svgEl('circle', { cx: bx, cy: cyBulb, r: r, fill: color }, bulb);
          // блик
          svgEl('circle', { cx: bx - r * 0.3, cy: cyBulb - r * 0.32, r: r * 0.3, fill: '#ffffff', opacity: '0.75' }, bulb);

          idx++;
        }
      }
    };

    const scheduleGarland = () => {
      if (pending) return;
      pending = requestAnimationFrame(() => {
        pending = 0;
        buildGarland();
      });
    };

    buildGarland();
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(scheduleGarland).observe(garlandSvg);
    } else {
      window.addEventListener('resize', scheduleGarland);
    }
    window.addEventListener('orientationchange', scheduleGarland);
  }

  /* ======================= снег ======================= */

  const snowCanvas = document.getElementById('snow');

  if (snowCanvas && snowCanvas.getContext) {
    const sctx = snowCanvas.getContext('2d');
    let flakes = [];
    let sw = 0;
    let sh = 0;

    const makeFlakes = () => {
      const count = Math.round(Math.min(130, Math.max(40, sw / 11)));
      flakes = Array.from({ length: count }, () => ({
        x: Math.random() * sw,
        y: Math.random() * sh,
        r: Math.random() * 1.5 + 0.6,
        speed: Math.random() * 0.4 + 0.2,
        drift: Math.random() * 0.4 - 0.2,
        phase: Math.random() * Math.PI * 2,
        alpha: Math.random() * 0.4 + 0.25
      }));
    };

    const drawSnow = (now) => {
      sctx.clearRect(0, 0, sw, sh);
      for (const f of flakes) {
        if (!reduceMotion) {
          f.y += f.speed * (0.6 + f.r / 2);
          f.x += f.drift + Math.sin(now / 1400 + f.phase) * 0.2;
          if (f.y > sh + 6) { f.y = -6; f.x = Math.random() * sw; }
          if (f.x > sw + 6) f.x = -6;
          if (f.x < -6) f.x = sw + 6;
        }
        sctx.beginPath();
        sctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        sctx.fillStyle = 'rgba(255,255,255,' + f.alpha + ')';
        sctx.fill();
      }
      if (!reduceMotion) requestAnimationFrame(drawSnow);
    };

    const resizeSnow = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      sw = window.innerWidth;
      sh = window.innerHeight;
      snowCanvas.width = Math.round(sw * dpr);
      snowCanvas.height = Math.round(sh * dpr);
      sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      makeFlakes();
      if (reduceMotion) drawSnow(0);
    };

    resizeSnow();
    if (!reduceMotion) requestAnimationFrame(drawSnow);
    window.addEventListener('resize', resizeSnow);
  }

  /* ======================= счётчик посетителей ======================= */

  const COUNTER_BASE = 'https://abacus.jasoncameron.dev';
  const COUNTER_NS = 'fohin6-hny-2027';
  const KEY_VISITED = 'hny_visited_v1';
  const KEY_OPENED = 'hny_opened_v1';

  const statsEl = document.getElementById('stats');
  const stats = { visits: 0, opened: 0 };

  function storeGet(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }

  function storeSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) { /* приватный режим */ }
  }

  function fetchJson(url, timeoutMs) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs || 6000) : 0;
    return fetch(url, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
      .finally(() => clearTimeout(timer));
  }

  function counterUrl(action, key) {
    return COUNTER_BASE + '/' + action + '/' + COUNTER_NS + '/' + key;
  }

  function renderStats() {
    if (!statsEl || !stats.visits) return;
    let text = 'Посетителей: ' + stats.visits;
    if (stats.opened > 0) text += ' · Подарок открыли: ' + stats.opened;
    statsEl.textContent = text;
    statsEl.hidden = false;
  }

  function fetchOpened() {
    return fetchJson(counterUrl('get', 'opened'))
      .then((data) => {
        stats.opened = Number(data && data.value) || 0;
        renderStats();
      })
      .catch(() => {});
  }

  function initCounter() {
    if (!statsEl || typeof fetch !== 'function') return;

    // «visits» увеличиваем один раз на браузер, потом только читаем
    const visited = storeGet(KEY_VISITED) === '1';
    const request = visited
      ? fetchJson(counterUrl('get', 'visits'))
      : fetchJson(counterUrl('hit', 'visits')).then((data) => {
          storeSet(KEY_VISITED, '1');
          return data;
        });

    request
      .then((data) => {
        stats.visits = Number(data && data.value) || 0;
        renderStats();
        return fetchOpened();
      })
      .catch(() => { /* сервис недоступен — просто не показываем счётчик */ });
  }

  // «opened» — сколько человек нажали «Открыть подарок» (один раз на браузер)
  function countOpened() {
    if (!statsEl) return;
    if (storeGet(KEY_OPENED) === '1') return;

    fetchJson(counterUrl('hit', 'opened'))
      .then((data) => {
        storeSet(KEY_OPENED, '1');
        const value = Number(data && data.value) || 0;
        if (value > 0) {
          stats.opened = value;
          renderStats();
        }
      })
      .catch(() => {});
  }

  initCounter();

  /* ======================= поздравление ======================= */

  const screen = document.getElementById('screen');
  const video = document.getElementById('video');
  const openBtn = document.getElementById('openBtn');
  const intro = document.getElementById('intro');
  const loader = document.getElementById('loader');
  const replay = document.getElementById('replay');
  const replayBtn = document.getElementById('replayBtn');
  const loaderText = document.getElementById('loaderText');
  const bar = document.getElementById('bar');
  const barFill = document.getElementById('barFill');
  const percent = document.getElementById('percent');
  const caption = document.getElementById('caption');
  const timerEl = document.getElementById('timer');
  const timerNote = document.getElementById('timerNote');

  const DEFAULT_CAPTION = 'Подарок уже ждёт — осталось только нажать';
  const LOAD_TIME = 2100; // длительность «распаковки подарка», мс
  const COUNTDOWN_FROM = 5 * 60; // «подарок ждёт» 5 минут, сек

  const STEPS = [
    { until: 38, text: 'Зажигаем гирлянды…' },
    { until: 74, text: 'Распаковываем подарок…' },
    { until: 97, text: 'Ловим праздничное настроение…' },
    { until: 100, text: 'Почти готово…' }
  ];

  let loading = false;

  /* ---------- случайный ролик ---------- */

  const VIDEO_SOURCES = [
    'assets/greeting.mp4',
    'assets/greeting-2.mp4',
    'assets/greeting-3.mp4'
  ];
  let currentSource = '';

  // каждый показ — случайный ролик, но не тот же самый, что был до этого
  function pickVideoSource() {
    const pool = VIDEO_SOURCES.filter((src) => src !== currentSource);
    const list = pool.length ? pool : VIDEO_SOURCES;
    return list[Math.floor(Math.random() * list.length)];
  }

  function prepareVideo(src) {
    if (currentSource === src && video.getAttribute('src') === src) return;
    currentSource = src;
    video.pause();
    while (video.firstChild) video.removeChild(video.firstChild);
    video.setAttribute('src', src);
    video.load();
  }

  /* ---------- таймер-«крючок» ---------- */

  const countdownStart = Date.now();
  let timerId = 0;

  function stopTimer() {
    if (timerId) {
      clearInterval(timerId);
      timerId = 0;
    }
  }

  function updateTimer() {
    const left = Math.max(0, COUNTDOWN_FROM - Math.floor((Date.now() - countdownStart) / 1000));
    const m = String(Math.floor(left / 60)).padStart(2, '0');
    const s = String(left % 60).padStart(2, '0');
    if (timerEl) timerEl.textContent = m + ':' + s;

    if (left === 0) {
      stopTimer();
      if (timerNote) {
        timerNote.textContent = 'Последний шанс открыть подарок!';
        timerNote.classList.add('is-over');
      }
    }
  }

  if (timerEl) {
    updateTimer();
    timerId = setInterval(updateTimer, 500);
  }

  /* ---------- имитация загрузки ---------- */

  function resetLoader() {
    barFill.style.width = '0%';
    bar.setAttribute('aria-valuenow', '0');
    percent.textContent = '0%';
    loaderText.textContent = STEPS[0].text;
  }

  // Плавная имитация загрузки: 0 → 100% за LOAD_TIME
  function runFakeLoading(done) {
    if (loading) return;
    loading = true;
    resetLoader();

    const start = performance.now();
    let lastStep = -1;

    const tick = (now) => {
      const t = Math.min(1, (now - start) / LOAD_TIME);
      const eased = 1 - Math.pow(1 - t, 2.2);
      const p = Math.round(eased * 100);

      barFill.style.width = p + '%';
      bar.setAttribute('aria-valuenow', String(p));
      percent.textContent = p + '%';

      const stepIndex = STEPS.findIndex((s) => p < s.until);
      const idx = stepIndex === -1 ? STEPS.length - 1 : stepIndex;
      if (idx !== lastStep) {
        lastStep = idx;
        loaderText.textContent = STEPS[idx].text;
      }

      if (t < 1) {
        requestAnimationFrame(tick);
      } else {
        loading = false;
        setTimeout(done, 260);
      }
    };

    requestAnimationFrame(tick);
  }

  /* ---------- воспроизведение (без элементов управления) ---------- */

  function startPlayback() {
    let revealed = false;
    const reveal = () => {
      if (revealed) return;
      revealed = true;
      stopTimer();
      screen.classList.remove('replay');
      screen.classList.add('started', 'playing');
      replay.hidden = true;
      loader.hidden = true;
      caption.textContent = 'С праздником! Пусть новый год будет добрым и счастливым.';
      video.removeEventListener('playing', reveal);
    };

    video.addEventListener('playing', reveal);

    const promise = video.play();
    if (promise && typeof promise.catch === 'function') {
      promise.catch(() => {
        video.removeEventListener('playing', reveal);
        // если браузер не дал запустить — возвращаем кнопку
        loader.hidden = true;
        intro.hidden = false;
        caption.textContent = DEFAULT_CAPTION;
        screen.classList.remove('started', 'playing');
        document.body.classList.remove('cursor-hidden');
      });
    }
  }

  function showLoader() {
    // подарок открыт — прячем курсор по всей странице (на ПК)
    document.body.classList.add('cursor-hidden');
    intro.hidden = true;
    replay.hidden = true;
    loader.hidden = false;
    screen.classList.remove('replay');

    runFakeLoading(() => {
      // на телефонах разворачиваем экран на весь экран
      const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      if (coarse && typeof screen.requestFullscreen === 'function') {
        screen.requestFullscreen().catch(() => {});
      }
      startPlayback();
    });
  }

  openBtn.addEventListener('click', () => {
    countOpened();
    prepareVideo(pickVideoSource());
    showLoader();
  });

  replayBtn.addEventListener('click', () => {
    if (loading) return;
    // повтор показывает тот же ролик, что только что закончился
    video.currentTime = 0;
    showLoader();
  });

  video.addEventListener('ended', () => {
    screen.classList.remove('playing');
    screen.classList.add('replay');
    loader.hidden = true;
    intro.hidden = true;
    replay.hidden = false;
    caption.textContent = 'Хотите посмотреть ещё раз?';
  });

  // нативных контролов у видео нет: клик по кадру ставит на паузу / продолжает
  video.addEventListener('click', () => {
    if (!screen.classList.contains('playing')) return;
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  });

  /* ======================= попытка закрыть вкладку ======================= */

  window.addEventListener('beforeunload', (e) => {
    // браузер покажет своё стандартное окно «Покинуть страницу?»
    e.preventDefault();
    e.returnValue = '';
  });
})();
