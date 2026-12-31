(() => {
  'use strict';

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ======================= общие помощники ======================= */

  const toastEl = document.getElementById('toast');
  const eggStatusEl = document.getElementById('eggStatus');
  const eggStatuses = new Map();
  let toastTimer = 0;

  function showToast(text, ms) {
    if (!toastEl) return;
    clearTimeout(toastTimer);
    toastEl.textContent = text;
    toastEl.hidden = false;
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms || 3000);
  }

  // строки состояния в подвале: «Режим: диско-гирлянда», «Все подарки распакованы» и т. п.
  function setEggStatus(key, text) {
    if (text) eggStatuses.set(key, text);
    else eggStatuses.delete(key);
    if (!eggStatusEl) return;
    const values = Array.from(eggStatuses.values());
    if (!values.length) {
      eggStatusEl.hidden = true;
      eggStatusEl.textContent = '';
    } else {
      eggStatusEl.textContent = values.join(' · ');
      eggStatusEl.hidden = false;
    }
  }

  function storeGet(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }

  function storeSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) { /* приватный режим */ }
  }

  /* ======================= гирлянды ======================= */

  const garlandSvg = document.getElementById('garland');
  let garlandGold = false;
  let garlandApi = null;

  if (garlandSvg) {
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const BULB_COLORS = ['#1ed760', '#f3727f', '#ffa42b', '#539df5', '#ffd166', '#fdfdfd'];
    const GOLD_COLORS = ['#ffd166', '#ffb347', '#ffe08a', '#f6c453', '#ffcf5c'];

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

      const colors = garlandGold ? GOLD_COLORS : BULB_COLORS;
      const defs = svgEl('defs', {}, garlandSvg);
      colors.forEach((color, i) => {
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
          const ci = idx % colors.length;
          const color = colors[ci];
          const r = bulbR;
          const cyBulb = by + r * 1.35;

          const bulb = svgEl('g', {
            class: 'bulb',
            style: '--i:' + idx + ';--dur:' + (2.4 + (idx % 5) * 0.35).toFixed(2) + 's;--delay:-' + ((idx * 0.47) % 3.2).toFixed(2) + 's'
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

    garlandApi = {
      setGold(on) {
        if (garlandGold === !!on) return;
        garlandGold = !!on;
        lastW = 0;
        lastH = 0;
        scheduleGarland();
      }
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

  let snowStorm = false;
  let snowBoostUntil = 0;
  let snowApi = null;
  const snowCanvas = document.getElementById('snow');

  if (snowCanvas && snowCanvas.getContext) {
    const sctx = snowCanvas.getContext('2d');
    let flakes = [];
    let sw = 0;
    let sh = 0;

    const flakeCount = () => {
      let count = Math.round(Math.min(130, Math.max(40, sw / 11)));
      if (snowStorm) count = Math.round(count * 1.6);
      if (performance.now() < snowBoostUntil) count = Math.round(count * 2);
      return Math.min(320, count);
    };

    const makeFlakes = () => {
      const count = flakeCount();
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
      const boost = now < snowBoostUntil;
      const speedMul = snowStorm ? 3.2 : (boost ? 1.25 : 1);
      const wind = snowStorm ? 1.5 + Math.sin(now / 260) * 1.1 : 0;
      for (const f of flakes) {
        if (!reduceMotion) {
          f.y += f.speed * (0.6 + f.r / 2) * speedMul;
          f.x += f.drift + Math.sin(now / 1400 + f.phase) * 0.2 * (snowStorm ? 3 : 1) + wind;
          if (f.y > sh + 6) {
            f.y = -6;
            f.x = snowStorm ? (wind >= 0 ? -6 : sw + 6) : Math.random() * sw;
          }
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

    snowApi = {
      setStorm(on) {
        snowStorm = !!on;
        makeFlakes();
        if (reduceMotion) drawSnow(0);
      },
      partyBoost(ms) {
        snowBoostUntil = performance.now() + ms;
        makeFlakes();
        if (reduceMotion) drawSnow(0);
        setTimeout(() => {
          if (performance.now() >= snowBoostUntil) {
            makeFlakes();
            if (reduceMotion) drawSnow(0);
          }
        }, ms + 60);
      }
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
  const badge = document.getElementById('badge');
  const timerNote = document.getElementById('timerNote');
  let timerEl = document.getElementById('timer');

  const DEFAULT_CAPTION = 'Подарок уже ждёт — осталось только нажать';
  const PLAY_CAPTION = 'С праздником! Пусть новый год будет добрым и счастливым.';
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
  // шансы появления: greeting.mp4 — 10%, остальные два — поровну (по 45%)
  const VIDEO_WEIGHTS = {
    'assets/greeting.mp4': 10,
    'assets/greeting-2.mp4': 45,
    'assets/greeting-3.mp4': 45
  };
  let currentSource = '';
  let replayStreak = 0; // сколько раз подряд нажали «Посмотреть ещё раз»
  let playCaption = ''; // подпись, которая появится после загрузки

  // каждый показ — случайный ролик с учётом шансов, но не тот же самый, что был до этого
  function pickVideoSource() {
    const pool = VIDEO_SOURCES.filter((src) => src !== currentSource);
    const list = pool.length ? pool : VIDEO_SOURCES;
    let total = 0;
    for (const src of list) total += VIDEO_WEIGHTS[src] || 0;
    if (total <= 0) return list[Math.floor(Math.random() * list.length)];

    // если один из роликов исключён (только что был), шансы оставшихся пересчитываются пропорционально
    let roll = Math.random() * total;
    for (const src of list) {
      roll -= VIDEO_WEIGHTS[src] || 0;
      if (roll < 0) return src;
    }
    return list[list.length - 1];
  }

  function prepareVideo(src) {
    if (currentSource === src && video.getAttribute('src') === src) return;
    currentSource = src;
    video.pause();
    while (video.firstChild) video.removeChild(video.firstChild);
    video.setAttribute('src', src);
    video.load();
  }

  /* ---------- говорящий бюст «Некий Мистер П» ---------- */

  const misters = document.getElementById('misters');
  const bubble = document.getElementById('bubble');
  const bubbleText = document.getElementById('bubbleText');
  const bubbleClose = document.getElementById('bubbleClose');

  const MISTER_LINES = [
    'Я — Некий Мистер П, бронзовый свидетель эпохи. Смотрите, как бы этот год не посмотрел на вас в ответ.',
    'Гирлянда любит аплодисменты! Пять раз по имени бренда — и она пустится в пляс.',
    'Снежинки на экране шепчут: коснись их трижды — и поднимется вьюга.',
    'Древний код сильнее времени: ↑ ↑ ↓ ↓ ← → ← → B A. Нет клавиатуры? Семь раз по бейджу «2027».',
    'Три повтора подряд — и судьба переменчива, как случайный подарок.',
    'Три подарка, три финала. Собери все — и гирлянда засияет золотом.',
    'Конфетти после финала — не случайность. Это знак свыше. Ну, или моя работа.',
    'В первоисточнике страницы спрятано больше, чем видит глаз. Загляни в консоль.',
    'Я видел, как начинался 2026-й. Потом начался 2027-й. Я всё ещё здесь, на всякий случай.',
    'Моя бронза переживёт и этот год. Чего и вам желаю — но не в бронзе, а в здравии.',
    'Итоги года — ниже. Я бы сказал, что это летопись, но я скромен.',
    { pre: 'Слышишь, как звенит бронза? Это ', link: 'ZOV', href: 'https://muz.lc/JFvWg', post: ' — нажми, и эпоха зазвучит.' }
  ];

  let misterLine = -1;
  let bubbleTimer = 0;

  function renderMisterLine(line) {
    while (bubbleText.firstChild) bubbleText.removeChild(bubbleText.firstChild);
    if (typeof line === 'string') {
      bubbleText.textContent = line;
      return;
    }
    if (line.pre) bubbleText.appendChild(document.createTextNode(line.pre));
    const link = document.createElement('a');
    link.className = 'bubble-link';
    link.href = line.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = line.link;
    bubbleText.appendChild(link);
    if (line.post) bubbleText.appendChild(document.createTextNode(line.post));
  }

  function hideBubble() {
    if (bubbleTimer) {
      clearTimeout(bubbleTimer);
      bubbleTimer = 0;
    }
    if (bubble) bubble.hidden = true;
  }

  function showMisterLine(side) {
    if (!bubble || !bubbleText) return;
    const next = misterLine < 0
      ? Math.floor(Math.random() * MISTER_LINES.length)
      : (misterLine + 1) % MISTER_LINES.length;
    misterLine = next;
    renderMisterLine(MISTER_LINES[next]);
    bubble.hidden = false;
    bubble.classList.toggle('bubble-left', side !== 'right');
    bubble.classList.toggle('bubble-right', side === 'right');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(hideBubble, 10000);
  }

  if (misters) {
    misters.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.mister') : null;
      if (!btn) return;
      showMisterLine(btn.getAttribute('data-side') === 'right' ? 'right' : 'left');
    });
  }

  if (bubbleClose) bubbleClose.addEventListener('click', hideBubble);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hideBubble();
  });

  /* ---------- таймер-«крючок» ---------- */

  let countdownStart = Date.now();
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

  // сброс таймера на 05:00 (чит-код): возвращаем разметку, если время уже истекло
  function resetCountdown() {
    stopTimer();
    countdownStart = Date.now();
    if (timerNote) {
      timerNote.classList.remove('is-over');
      timerNote.innerHTML = 'Подарок ждёт ещё <strong id="timer">05:00</strong>';
      timerEl = document.getElementById('timer');
    }
    updateTimer();
    timerId = setInterval(updateTimer, 500);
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
      caption.textContent = playCaption || PLAY_CAPTION;
      playCaption = '';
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
        playCaption = '';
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
    stopConfetti(true);

    runFakeLoading(() => {
      // на телефонах разворачиваем экран на весь экран
      const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      if (coarse && typeof screen.requestFullscreen === 'function') {
        screen.requestFullscreen().catch(() => {});
      }
      startPlayback();
    });
  }

  /* ---------- конфетти и «Ура!» после финала ---------- */

  const confettiCanvas = document.getElementById('confetti');
  const cheerEl = document.getElementById('cheer');
  const CONFETTI_COLORS = ['#1ed760', '#f3727f', '#ffa42b', '#539df5', '#ffd166', '#ffffff'];
  const CHEER_TIME = 1900;

  let confettiCtx = null;
  let confettiW = 0;
  let confettiH = 0;
  let confettiPieces = [];
  let confettiRaf = 0;
  let cheerTimer = 0;

  function hideCheer() {
    if (cheerTimer) {
      clearTimeout(cheerTimer);
      cheerTimer = 0;
    }
    if (cheerEl) cheerEl.classList.remove('show');
  }

  function showCheer() {
    if (!cheerEl) return;
    clearTimeout(cheerTimer);
    cheerEl.classList.remove('show');
    void cheerEl.offsetWidth;
    cheerEl.classList.add('show');
    cheerTimer = setTimeout(() => {
      cheerEl.classList.remove('show');
      cheerTimer = 0;
    }, CHEER_TIME);
  }

  function stopConfetti(clearCheer) {
    if (confettiRaf) {
      cancelAnimationFrame(confettiRaf);
      confettiRaf = 0;
    }
    confettiPieces = [];
    if (confettiCtx) confettiCtx.clearRect(0, 0, confettiW, confettiH);
    if (clearCheer) hideCheer();
  }

  function launchConfetti() {
    if (!confettiCanvas || !confettiCanvas.getContext || reduceMotion) return;
    stopConfetti(false);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    confettiW = screen.clientWidth;
    confettiH = screen.clientHeight;
    if (!confettiW || !confettiH) return;

    confettiCanvas.width = Math.round(confettiW * dpr);
    confettiCanvas.height = Math.round(confettiH * dpr);
    confettiCtx = confettiCanvas.getContext('2d');
    confettiCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const count = confettiW < 500 ? 110 : 170;
    confettiPieces = Array.from({ length: count }, (_, i) => {
      const fromLeft = i % 2 === 0;
      return {
        x: fromLeft
          ? confettiW * (0.03 + Math.random() * 0.08)
          : confettiW * (0.89 + Math.random() * 0.08),
        y: confettiH * (0.82 + Math.random() * 0.12),
        vx: (fromLeft ? 1 : -1) * (0.34 + Math.random() * 0.52) * confettiW,
        vy: -(0.85 + Math.random() * 0.95) * confettiH,
        w: 5 + Math.random() * 6,
        h: 3 + Math.random() * 4.5,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 12,
        tilt: Math.random() * Math.PI * 2,
        vtilt: 5 + Math.random() * 8
      };
    });

    const start = performance.now();
    let last = start;
    const gravity = confettiH * 1.55;

    const tick = (now) => {
      const dt = Math.min(0.045, Math.max(0.001, (now - last) / 1000));
      last = now;
      const age = now - start;
      confettiCtx.clearRect(0, 0, confettiW, confettiH);

      let alive = 0;
      for (const p of confettiPieces) {
        p.vx *= Math.pow(0.62, dt);
        p.vy += gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        p.tilt += p.vtilt * dt;

        if (p.y < confettiH + 24 && p.x > -30 && p.x < confettiW + 30) alive++;

        const alpha = age > 2700 ? Math.max(0, 1 - (age - 2700) / 500) : 1;
        if (alpha <= 0) continue;

        confettiCtx.save();
        confettiCtx.globalAlpha = alpha;
        confettiCtx.translate(p.x, p.y);
        confettiCtx.rotate(p.rot);
        confettiCtx.scale(1, Math.max(0.22, Math.abs(Math.cos(p.tilt))));
        confettiCtx.fillStyle = p.color;
        confettiCtx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        confettiCtx.restore();
      }

      if (age < 3200 && alive > 0) {
        confettiRaf = requestAnimationFrame(tick);
      } else {
        confettiRaf = 0;
        confettiCtx.clearRect(0, 0, confettiW, confettiH);
      }
    };

    confettiRaf = requestAnimationFrame(tick);
  }

  window.addEventListener('resize', () => {
    if (confettiRaf) stopConfetti(false);
  });

  /* ======================= пасхалки ======================= */

  const brand = document.querySelector('.brand');
  const flakeEls = Array.from(document.querySelectorAll('.flake'));

  let partyActive = false;
  let stormActive = false;
  let logoClicks = 0;
  let logoTimer = 0;
  let flakeClicks = 0;
  let flakeTimer = 0;
  let badgeClicks = 0;
  let badgeTimer = 0;

  /* ---------- 5 кликов по логотипу: диско-гирлянда ---------- */

  function toggleParty() {
    partyActive = !partyActive;
    document.body.classList.toggle('party', partyActive);
    if (partyActive) {
      setEggStatus('party', 'Режим: диско-гирлянда');
      if (snowApi) snowApi.partyBoost(10000);
      showToast('Диско-гирлянда включена', 2600);
    } else {
      setEggStatus('party', '');
      showToast('Диско-гирлянда выключена', 2200);
    }
  }

  if (brand) {
    brand.addEventListener('click', (e) => {
      e.preventDefault();
      logoClicks += 1;
      clearTimeout(logoTimer);
      logoTimer = setTimeout(() => { logoClicks = 0; }, 2600);
      if (logoClicks >= 5) {
        logoClicks = 0;
        clearTimeout(logoTimer);
        toggleParty();
      }
    });
  }

  /* ---------- 3 клика по снежинкам: снежная буря ---------- */

  function setSnowstorm(on) {
    stormActive = !!on;
    document.body.classList.toggle('snowstorm', stormActive);
    if (snowApi) snowApi.setStorm(stormActive);
    if (stormActive) {
      setEggStatus('storm', 'Режим: снежная буря');
      showToast('Снежная буря!', 2400);
    } else {
      setEggStatus('storm', '');
      showToast('Вьюга утихла', 2000);
    }
  }

  flakeEls.forEach((flake) => {
    flake.addEventListener('click', (e) => {
      e.stopPropagation();
      if (stormActive) {
        flakeClicks = 0;
        clearTimeout(flakeTimer);
        setSnowstorm(false);
        return;
      }
      flakeClicks += 1;
      clearTimeout(flakeTimer);
      flakeTimer = setTimeout(() => { flakeClicks = 0; }, 3000);
      if (flakeClicks >= 3) {
        flakeClicks = 0;
        clearTimeout(flakeTimer);
        setSnowstorm(true);
      }
    });
  });

  /* ---------- Konami-код или 7 кликов по бейджу: режим Деда Мороза ---------- */

  function activateKonami() {
    document.body.classList.add('santa');
    setEggStatus('santa', 'Режим Деда Мороза');
    resetCountdown();
    showToast('Чит-код активирован: режим Деда Мороза', 3800);
    if (window.console && console.log) {
      try {
        console.log('%cЧит-код активирован', 'color:#1ed760;font-weight:700');
      } catch (e) { /* консоль недоступна */ }
    }
  }

  const KONAMI = [
    'ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown',
    'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight',
    'KeyB', 'KeyA'
  ];
  let konamiPos = 0;

  document.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target;
    const tag = target && target.tagName ? target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || (target && target.isContentEditable)) return;

    // code не зависит от раскладки: B и A сработают и на русской клавиатуре
    const key = e.code || e.key;
    if (key === KONAMI[konamiPos]) {
      konamiPos += 1;
      if (konamiPos === KONAMI.length) {
        konamiPos = 0;
        activateKonami();
      }
    } else {
      konamiPos = key === KONAMI[0] ? 1 : 0;
    }
  });

  if (badge) {
    badge.addEventListener('click', () => {
      badgeClicks += 1;
      clearTimeout(badgeTimer);
      badgeTimer = setTimeout(() => { badgeClicks = 0; }, 2600);
      if (badgeClicks >= 7) {
        badgeClicks = 0;
        clearTimeout(badgeTimer);
        activateKonami();
      }
    });
  }

  /* ---------- коллекционер: все три финала до конца ---------- */

  const WATCHED_KEY = 'hny_watched_v1';
  const watched = new Set();
  let collectorDone = false;

  function loadWatched() {
    watched.clear();
    try {
      const raw = storeGet(WATCHED_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        for (const src of parsed) {
          if (typeof src === 'string' && VIDEO_SOURCES.indexOf(src) !== -1) watched.add(src);
        }
      }
    } catch (e) { /* повреждённые данные — начинаем коллекцию заново */ }
  }

  function enableCollector(announce) {
    collectorDone = true;
    document.body.classList.add('collector');
    if (garlandApi) garlandApi.setGold(true);
    setEggStatus('collector', 'Все подарки распакованы');
    if (announce) showToast('Все подарки распакованы — гирлянда стала золотой', 4200);
  }

  function markWatched(src) {
    if (!src || VIDEO_SOURCES.indexOf(src) === -1) return watched.size;
    if (!watched.has(src)) {
      watched.add(src);
      storeSet(WATCHED_KEY, JSON.stringify(Array.from(watched)));
      if (watched.size >= VIDEO_SOURCES.length && !collectorDone) enableCollector(true);
    }
    return watched.size;
  }

  function printConsoleHints() {
    if (!window.console || !console.log) return;
    try {
      console.log('%cНЕКИЙ МИСТЕР П', 'background:#1ed760;color:#000;font-weight:700;padding:4px 10px;border-radius:9999px;letter-spacing:1.4px;font-size:12px');
      console.log('%cТайные знания для любопытных:\n• 5 кликов по логотипу «Тайный Санта» — диско-гирлянда\n• 3 клика по снежинкам на экране — снежная буря\n• 7 кликов по бейджу «2027» или ↑↑↓↓←→←→BA — режим Деда Мороза\n• 3 повтора подряд — сюрприз внутри сюрприза\n• 3 разных финала — золотая гирлянда\n• Конфетти после финала — не случайность', 'color:#b3b3b3;font-size:12px;line-height:1.6');
    } catch (e) { /* консоль недоступна */ }
  }

  function initEggs() {
    loadWatched();
    if (watched.size >= VIDEO_SOURCES.length) {
      enableCollector(false);
    }
    printConsoleHints();
  }

  /* ---------- обработчики подарка ---------- */

  openBtn.addEventListener('click', () => {
    countOpened();
    replayStreak = 0;
    playCaption = '';
    prepareVideo(pickVideoSource());
    showLoader();
  });

  replayBtn.addEventListener('click', () => {
    if (loading) return;
    replayStreak += 1;

    if (replayStreak >= 3) {
      // третий повтор подряд — вместо повтора другой случайный подарок
      replayStreak = 0;
      playCaption = 'Сюрприз внутри сюрприза! С праздником!';
      showToast('Сюрприз внутри сюрприза', 3200);
      prepareVideo(pickVideoSource());
    } else {
      // повтор показывает тот же ролик, что только что закончился
      playCaption = '';
      video.currentTime = 0;
    }
    showLoader();
  });

  video.addEventListener('ended', () => {
    screen.classList.remove('playing');
    screen.classList.add('replay');
    loader.hidden = true;
    intro.hidden = true;
    replay.hidden = false;

    const count = markWatched(currentSource);
    if (count >= VIDEO_SOURCES.length) {
      caption.textContent = 'Все подарки распакованы! Хотите посмотреть ещё раз?';
    } else {
      caption.textContent = 'Распаковано ' + count + ' из ' + VIDEO_SOURCES.length + ' · Хотите посмотреть ещё раз?';
    }

    showCheer();
    launchConfetti();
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

  initEggs();

  /* ======================= попытка закрыть вкладку ======================= */

  window.addEventListener('beforeunload', (e) => {
    // браузер покажет своё стандартное окно «Покинуть страницу?»
    e.preventDefault();
    e.returnValue = '';
  });
})();
