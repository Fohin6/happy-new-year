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

  // у левого и правого Мистера П свои наборы реплик: подсказки не повторяются,
  // а остальное — пафосные изречения бронзовой эпохи
  const MISTER_LINES = {
    left: [
      'Я — Некий Мистер П, бронзовый свидетель эпохи. Смотрите, как бы этот год не посмотрел на вас в ответ.',
      'Гирлянда любит аплодисменты! Пять раз по имени бренда — и она пустится в пляс.',
      'Я видел, как начинался 2026-й. Потом начался 2027-й. Я всё ещё здесь, на всякий случай.',
      'Древний код сильнее времени: ↑ ↑ ↓ ↓ ← → ← → B A. Нет клавиатуры? Семь раз по бейджу «2027».',
      'Моя бронза переживёт и этот год. Чего и вам желаю — но не в бронзе, а в здравии.',
      'Три повтора подряд — и судьба переменчива, как случайный подарок.',
      'Меня отлили в бронзе, но не в бронзе дело. Дело — в осанке.',
      'Я не даю советов. Я вещаю. А вещание, в отличие от советов, бесплатно.',
      'В первоисточнике страницы спрятано больше, чем видит глаз. Загляни в консоль.',
      'Итоги года — ниже. Я бы сказал, что это летопись, но я скромен.',
      'Если жизнь даёт вам лимоны — сделайте вид, что просили гранит.',
      'Улыбайтесь. Камера всё равно где-то есть.',
      'Слушайте тишину. Иногда в ней слышится «6-7».'
    ],
    right: [
      'Я — Некий Мистер П. Тот, что справа. Тот, что слева, — тоже я, но с другой стороны бронзы.',
      'Снежинки на экране шепчут: коснись их трижды — и поднимется вьюга.',
      'Бронза не стареет. Она приобретает патину. Это почти то же самое, но звучит дороже.',
      'Три подарка, три финала. Собери все — и гирлянда засияет золотом.',
      'Я пережил все новогодние корпоративы этого года. Молча. Это тоже подвиг.',
      'Конфетти после финала — не случайность. Это знак свыше. Ну, или моя работа.',
      'Мемы в итогах не только читают. Нажми на любой — и он зазвучит.',
      'Оливье, мандарины, гирлянды… Я наблюдаю за этим с достоинством.',
      { pre: 'Слышишь, как звенит бронза? Это ', link: 'ZOV', href: 'https://muz.lc/JFvWg', post: ' — нажми, и эпоха зазвучит.' },
      'С правой стороны виднее. Особенно итоги года.',
      'Если вам грустно — посмотрите на меня. Мне хуже: я застыл в торжественной позе навсегда.',
      'Обещаю: в новом году будет лучше. Я уже отлит в этой уверенности.',
      'Не благодарите. Лучше нажмите на что-нибудь блестящее.'
    ]
  };

  const misterPos = { left: -1, right: -1 };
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
    const key = side === 'right' ? 'right' : 'left';
    const lines = MISTER_LINES[key];
    const next = misterPos[key] < 0
      ? Math.floor(Math.random() * lines.length)
      : (misterPos[key] + 1) % lines.length;
    misterPos[key] = next;
    renderMisterLine(lines[next]);
    bubble.hidden = false;
    bubble.classList.toggle('bubble-left', key === 'left');
    bubble.classList.toggle('bubble-right', key === 'right');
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
    stopMemeSound();
    markSounding(null);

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

  /* ======================= звуки мемов ======================= */

  // Нажатие на карточку мема запускает его звук: если для мема есть запись
  // в assets/sounds — играет она, а для остальных звук синтезируется (Web Audio)
  // и фраза озвучивается встроенным голосом браузера.
  let audioCtx = null;
  let noiseBuffer = null;
  let activeSound = null;
  let memeAudio = null;
  let speechToken = 0;
  let soundCard = null;
  let soundCardTimer = 0;

  function getAudio() {
    if (!audioCtx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      try { audioCtx = new Ctor(); } catch (e) { audioCtx = null; }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      try { audioCtx.resume(); } catch (e) { /* возобновим при следующем клике */ }
    }
    return audioCtx;
  }

  function getNoiseBuffer(ctx) {
    if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
    const len = Math.max(1, Math.floor(ctx.sampleRate * 1.2));
    noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return noiseBuffer;
  }

  // один тон с огибающей; freq → to (скольжение), vib — вибрато в Гц
  function tone(ctx, out, o) {
    const t = ctx.currentTime + (o.at || 0);
    const dur = o.dur || 0.2;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = o.type || 'sine';
    const f0 = o.freq;
    const f1 = o.to || f0;
    osc.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);

    const peak = Math.max(0.0002, o.gain == null ? 0.15 : o.gain);
    const attack = o.attack == null ? 0.008 : o.attack;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + Math.min(attack, dur * 0.5));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.04);

    if (o.vib) {
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = o.vib;
      lfoGain.gain.value = o.vibDepth || 20;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      lfo.start(t);
      lfo.stop(t + dur + 0.04);
    }
  }

  // шумовой всплеск (хруст, «вжух», гул толпы, рычание)
  function noise(ctx, out, o) {
    const t = ctx.currentTime + (o.at || 0);
    const dur = o.dur || 0.3;
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = o.type || 'bandpass';
    const f0 = o.freq || 800;
    const f1 = o.to || f0;
    filter.frequency.setValueAtTime(Math.max(30, f0), t);
    if (f1 !== f0) filter.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    filter.Q.value = o.q == null ? 1 : o.q;

    const gain = ctx.createGain();
    const peak = Math.max(0.0002, o.gain == null ? 0.15 : o.gain);
    const attack = o.attack == null ? 0.01 : o.attack;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + Math.min(attack, dur * 0.5));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(t);
    src.stop(t + dur + 0.04);
  }

  // русский голос браузера: undefined — список ещё не загрузился, null — русского голоса нет
  function pickRuVoice() {
    try {
      const synth = window.speechSynthesis;
      const voices = synth && synth.getVoices ? synth.getVoices() : [];
      if (!voices || !voices.length) return undefined;
      for (const v of voices) {
        if (/^ru([-_]|$)/i.test(v.lang || '')) return v;
      }
      return null;
    } catch (e) {
      return undefined;
    }
  }

  function speakMeme(text, opts, token, delayMs) {
    if (!text || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance !== 'function') return;
    const synth = window.speechSynthesis;
    const run = () => {
      if (token !== speechToken) return;
      try {
        const u = new SpeechSynthesisUtterance(text);
        const voice = pickRuVoice();
        if (voice === null) return; // русского голоса нет — не коверкаем фразу
        if (voice) u.voice = voice;
        u.lang = 'ru-RU';
        if (opts) {
          if (opts.pitch != null) u.pitch = opts.pitch;
          if (opts.rate != null) u.rate = opts.rate;
          if (opts.volume != null) u.volume = opts.volume;
        }
        synth.speak(u);
      } catch (e) { /* голос недоступен */ }
    };
    if (delayMs) setTimeout(run, delayMs);
    else run();
  }

  function markSounding(card, ms) {
    if (soundCardTimer) {
      clearTimeout(soundCardTimer);
      soundCardTimer = 0;
    }
    if (soundCard) soundCard.classList.remove('is-sounding');
    soundCard = null;
    if (!card) return;
    soundCard = card;
    card.classList.remove('is-sounding');
    void card.offsetWidth; // перезапуск анимации эмодзи при повторном клике
    card.classList.add('is-sounding');
    soundCardTimer = setTimeout(() => {
      card.classList.remove('is-sounding');
      if (soundCard === card) soundCard = null;
      soundCardTimer = 0;
    }, ms || 1800);
  }

  function getMemeAudio() {
    if (!memeAudio) {
      try {
        memeAudio = document.createElement('audio');
        memeAudio.preload = 'auto';
      } catch (e) {
        memeAudio = null;
      }
    }
    return memeAudio;
  }

  function stopMemeAudio() {
    if (!memeAudio) return;
    try {
      memeAudio.pause();
      memeAudio.currentTime = 0;
    } catch (e) { /* ещё не загружен */ }
  }

  function stopMemeSound() {
    speechToken += 1;
    try {
      if ('speechSynthesis' in window && window.speechSynthesis) window.speechSynthesis.cancel();
    } catch (e) { /* без голоса */ }
    stopMemeAudio();
    if (activeSound && audioCtx) {
      const now = audioCtx.currentTime;
      const old = activeSound;
      activeSound = null;
      try {
        if (typeof old.gain.cancelAndHoldAtTime === 'function') old.gain.cancelAndHoldAtTime(now);
        else old.gain.cancelScheduledValues(now);
        old.gain.setTargetAtTime(0.0001, now, 0.015);
      } catch (e) { /* уже отключён */ }
      setTimeout(() => { try { old.disconnect(); } catch (e) {} }, 160);
    } else {
      activeSound = null;
    }
  }

  // записи, присланные для мемов (лежат в assets/sounds)
  const MEME_AUDIO = {
    kolbasenko: 'assets/sounds/kolbasenko.mp3',
    phone: 'assets/sounds/phone.mp3',
    pibble: 'assets/sounds/pibble.mp3',
    cheremsha: 'assets/sounds/cheremsha.mp3',
    fruits: 'assets/sounds/fruits.mp3',
    sixseven: 'assets/sounds/sixseven.mp3',
    haaland: 'assets/sounds/haaland.mp3',
    mbappe: 'assets/sounds/mbappe.mp3',
    mognu: 'assets/sounds/mognu.mp3',
    dog: 'assets/sounds/dog.mp3'
  };

  // синтезированные звуки: запасной вариант для записей и основной —
  // для мемов, к которым записей пока нет (Панч, «Муся, это ты?», Пухососы, Зазеркалье, Игорь Синяк)
  const MEME_SOUNDS = {
    // 01. Данил Колбасенко — мальчик просто прокричал своё имя
    kolbasenko: {
      dur: 2200,
      say: 'Данил Колбасенко!',
      sayOpts: { pitch: 1.25, rate: 1.05, volume: 1 },
      sayDelay: 140,
      play(ctx, out) {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(ctx, out, { type: 'square', freq: f, dur: 0.12, gain: 0.07, at: i * 0.075 }));
        noise(ctx, out, { dur: 0.35, freq: 900, to: 2600, gain: 0.05, q: 0.8, at: 0.02 });
      }
    },
    // 02. «Возьми телефон, детка» — строчка из трека и домашний танец
    phone: {
      dur: 2400,
      say: 'Возьми телефон, детка',
      sayOpts: { pitch: 0.95, rate: 0.92, volume: 1 },
      sayDelay: 380,
      play(ctx, out) {
        noise(ctx, out, { dur: 0.16, freq: 180, q: 2, gain: 0.08, at: 0 }); // вибрация телефона
        [659.25, 783.99, 880, 783.99, 659.25].forEach((f, i) => tone(ctx, out, { type: 'triangle', freq: f, dur: 0.16, gain: 0.12, at: 0.06 + i * 0.11 }));
      }
    },
    // 03. Панч — макака из зоопарка Итикавы
    punch: {
      dur: 1800,
      say: 'Панч!',
      sayOpts: { pitch: 1.7, rate: 0.95, volume: 1 },
      sayDelay: 380,
      play(ctx, out) {
        const whoop = (at, f0, f1, d) => {
          tone(ctx, out, { type: 'sine', freq: f0, to: f1, dur: d, gain: 0.16, at, vib: 24, vibDepth: 28 });
          noise(ctx, out, { dur: d, freq: 800, to: 1300, gain: 0.035, q: 1.5, at });
        };
        whoop(0, 340, 720, 0.16);
        whoop(0.17, 380, 820, 0.2);
      }
    },
    // 04. «Муся, это ты?» — кошка (и не только)
    musya: {
      dur: 2500,
      say: 'Муся, это ты?',
      sayOpts: { pitch: 1.15, rate: 0.92, volume: 1 },
      sayDelay: 620,
      play(ctx, out) {
        tone(ctx, out, { type: 'triangle', freq: 620, to: 1050, dur: 0.2, gain: 0.13, at: 0.02, vib: 6, vibDepth: 22 });
        tone(ctx, out, { type: 'triangle', freq: 1050, to: 560, dur: 0.34, gain: 0.12, at: 0.2, vib: 6, vibDepth: 26 });
      }
    },
    // 05. Собака-серфер Пиббл — сёрф-перебор и шум волны
    pibble: {
      dur: 2100,
      say: 'Пиббл!',
      sayOpts: { pitch: 1.45, rate: 1.05, volume: 1 },
      sayDelay: 160,
      play(ctx, out) {
        [329.63, 415.3, 493.88, 659.25].forEach((f, i) => tone(ctx, out, { type: 'triangle', freq: f, dur: 0.3, gain: 0.1, at: i * 0.09 }));
        noise(ctx, out, { dur: 0.9, freq: 420, to: 1300, gain: 0.055, q: 0.7, at: 0.05, attack: 0.35 });
      }
    },
    // 06. Черемша — абсурдный ИИ-гибрид льва и зайца
    cheremsha: {
      dur: 2100,
      say: 'Черемша…',
      sayOpts: { pitch: 0.65, rate: 0.88, volume: 1 },
      sayDelay: 620,
      play(ctx, out) {
        [[0, 1300], [0.1, 1000], [0.2, 1600], [0.32, 1150]].forEach(([at, f]) => {
          noise(ctx, out, { dur: 0.08, freq: f, q: 2.2, gain: 0.17, at });
        });
        tone(ctx, out, { type: 'sawtooth', freq: 92, to: 78, dur: 0.6, gain: 0.11, at: 0.06, vib: 17, vibDepth: 10 });
      }
    },
    // 07. ИИ-фрукты — бесконечный сериал про Клубнику, Банан и Яблоко
    fruits: {
      dur: 2800,
      say: 'Клубника, Банан, Яблоко!',
      sayOpts: { pitch: 1.3, rate: 1.15, volume: 1 },
      sayDelay: 420,
      play(ctx, out) {
        [1046.5, 1318.5, 1568, 1975.5, 2093].forEach((f, i) => tone(ctx, out, { type: 'sine', freq: f, dur: 0.1, gain: 0.11, at: i * 0.07 }));
        tone(ctx, out, { type: 'square', freq: 300, to: 920, dur: 0.34, gain: 0.035, at: 0.02, vib: 28, vibDepth: 40 });
      }
    },
    // 08. Пухососы — синие роботы-пылесосы для тополиного пуха
    pukhososy: {
      dur: 2600,
      say: 'Пухососы!',
      sayOpts: { pitch: 1.25, rate: 1.05, volume: 1 },
      sayDelay: 760,
      play(ctx, out) {
        noise(ctx, out, { dur: 0.42, freq: 320, to: 1700, gain: 0.12, q: 3, at: 0, attack: 0.08 });
        noise(ctx, out, { dur: 0.42, freq: 1700, to: 420, gain: 0.11, q: 3, at: 0.42 });
        tone(ctx, out, { type: 'sawtooth', freq: 58, dur: 0.85, gain: 0.055, at: 0, vib: 26, vibDepth: 16 });
      }
    },
    // 09. «6-7» (сикс-севен) — фраза, которая ничего не значит
    sixseven: {
      dur: 1900,
      say: 'Шесть. Семь!',
      sayOpts: { pitch: 1.1, rate: 0.95, volume: 1 },
      sayDelay: 200,
      play(ctx, out) {
        tone(ctx, out, { type: 'triangle', freq: 440, dur: 0.2, gain: 0.15, at: 0 });
        tone(ctx, out, { type: 'triangle', freq: 659.25, dur: 0.26, gain: 0.15, at: 0.14 });
        tone(ctx, out, { type: 'sine', freq: 1318.5, dur: 0.1, gain: 0.06, at: 0.14 });
      }
    },
    // 10. Эрлинг Холанд — стадионная труба и гул трибун
    haaland: {
      dur: 2600,
      say: 'Холанд! Холанд!',
      sayOpts: { pitch: 0.85, rate: 0.88, volume: 1 },
      sayDelay: 320,
      play(ctx, out) {
        tone(ctx, out, { type: 'sawtooth', freq: 130.81, dur: 0.42, gain: 0.1, at: 0 });
        tone(ctx, out, { type: 'sawtooth', freq: 196, dur: 0.42, gain: 0.1, at: 0.36 });
        tone(ctx, out, { type: 'sawtooth', freq: 261.63, dur: 0.7, gain: 0.11, at: 0.72, vib: 5, vibDepth: 3 });
        noise(ctx, out, { dur: 1.3, freq: 520, q: 0.6, gain: 0.05, at: 0.05, attack: 0.4, type: 'lowpass' });
      }
    },
    // 11. Мбаппе — диктатор: драматичное «дун-дун-ДУН»
    mbappe: {
      dur: 2800,
      say: 'Мбаппе — диктатор.',
      sayOpts: { pitch: 0.65, rate: 0.9, volume: 1 },
      sayDelay: 620,
      play(ctx, out) {
        tone(ctx, out, { type: 'sawtooth', freq: 82.41, dur: 0.26, gain: 0.14, at: 0 });
        tone(ctx, out, { type: 'sawtooth', freq: 98, dur: 0.26, gain: 0.14, at: 0.3 });
        tone(ctx, out, { type: 'sawtooth', freq: 123.47, dur: 0.75, gain: 0.15, at: 0.6, vib: 5, vibDepth: 2.5 });
        tone(ctx, out, { type: 'triangle', freq: 246.94, dur: 0.75, gain: 0.06, at: 0.6 });
      }
    },
    // 12. Зазеркалье — ретро-3D-вселенная с жутким закадровым голосом
    zazerkalye: {
      dur: 3000,
      say: 'Добро пожаловать в Зазеркалье…',
      sayOpts: { pitch: 0.55, rate: 0.85, volume: 1 },
      sayDelay: 320,
      play(ctx, out) {
        tone(ctx, out, { type: 'sawtooth', freq: 420, to: 170, dur: 0.9, gain: 0.055, at: 0, vib: 5, vibDepth: 16 });
        tone(ctx, out, { type: 'sawtooth', freq: 425, to: 166, dur: 0.9, gain: 0.055, at: 0.03, vib: 5, vibDepth: 16 });
        noise(ctx, out, { dur: 0.9, freq: 240, q: 0.8, gain: 0.05, at: 0, type: 'lowpass' });
      }
    },
    // 13. «Я тебя могну» — мощный удар и танец под «ЦУ Е ФА»
    mognu: {
      dur: 2200,
      say: 'Я тебя могну!',
      sayOpts: { pitch: 0.95, rate: 1.05, volume: 1 },
      sayDelay: 180,
      play(ctx, out) {
        [261.63, 329.63, 392].forEach((f) => tone(ctx, out, { type: 'sawtooth', freq: f, dur: 0.24, gain: 0.07, at: 0 }));
        tone(ctx, out, { type: 'sine', freq: 180, to: 760, dur: 0.24, gain: 0.13, at: 0.03 });
        tone(ctx, out, { type: 'sine', freq: 95, to: 46, dur: 0.36, gain: 0.2, at: 0.46 });
      }
    },
    // 14. «Вот такая фигня, собачка» — тигр в ванне и пёс рядом
    dog: {
      dur: 3000,
      say: 'Вот такая фигня, собачка.',
      sayOpts: { pitch: 0.9, rate: 0.95, volume: 1 },
      sayDelay: 520,
      play(ctx, out) {
        const bark = (at) => {
          tone(ctx, out, { type: 'sawtooth', freq: 210, to: 96, dur: 0.12, gain: 0.14, at });
          noise(ctx, out, { dur: 0.09, freq: 720, q: 1.2, gain: 0.08, at });
        };
        bark(0);
        bark(0.18);
      }
    },
    // 15. Игорь Синяк — «общероссийская бабушка» и бабушкины переборы
    sinyak: {
      dur: 2900,
      say: 'Здравствуйте, я Игорь Синяк!',
      sayOpts: { pitch: 1.3, rate: 0.92, volume: 1 },
      sayDelay: 280,
      play(ctx, out) {
        [329.63, 440, 554.37, 659.25].forEach((f, i) => tone(ctx, out, { type: 'triangle', freq: f, dur: 0.28, gain: 0.1, at: i * 0.1 }));
      }
    }
  };

  function playSynth(key, card, token) {
    const spec = MEME_SOUNDS[key];
    if (!spec) return;
    const ctx = getAudio();
    if (ctx) {
      try {
        const master = ctx.createGain();
        master.gain.value = 0.9;
        master.connect(ctx.destination);
        activeSound = master;
        spec.play(ctx, master);
      } catch (e) {
        // синтез не собрался — останется хотя бы голос
      }
    }
    speakMeme(spec.say, spec.sayOpts, token, spec.sayDelay || 0);
    markSounding(card, spec.dur);
  }

  function playMemeSound(key, card) {
    if (!MEME_AUDIO[key] && !MEME_SOUNDS[key]) return;
    stopMemeSound();
    const token = speechToken;
    const file = MEME_AUDIO[key];

    if (file) {
      const audio = getMemeAudio();
      if (audio) {
        let fellBack = false;
        const fallback = () => {
          if (fellBack || token !== speechToken) return;
          fellBack = true;
          if (MEME_SOUNDS[key]) playSynth(key, card, token);
        };

        audio.onloadedmetadata = () => {
          if (soundCard !== card || token !== speechToken) return;
          const d = isFinite(audio.duration) ? audio.duration : 6;
          markSounding(card, Math.max(1200, Math.min(60000, d * 1000 + 250)));
        };
        audio.onended = () => {
          if (soundCard === card) markSounding(null);
        };
        audio.onerror = fallback;

        audio.src = file;
        try { audio.currentTime = 0; } catch (e) { /* сбросится при загрузке */ }
        markSounding(card, 6000);
        const promise = audio.play();
        if (promise && typeof promise.catch === 'function') {
          promise.catch((err) => {
            // AbortError — просто переключились на другой звук
            if (!err || err.name !== 'AbortError') fallback();
          });
        }
        return;
      }
    }

    playSynth(key, card, token);
  }

  function initMemeSounds() {
    const cards = Array.from(document.querySelectorAll('.meme-card'));
    cards.forEach((card) => {
      const key = card.getAttribute('data-meme');
      if (!key || (!MEME_AUDIO[key] && !MEME_SOUNDS[key])) return;
      const title = card.querySelector('h4');
      card.classList.add('is-soundable');
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.setAttribute('aria-label', (title ? title.textContent : 'Мем') + ' — послушать звук мема');
      card.addEventListener('click', () => playMemeSound(key, card));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
          e.preventDefault();
          playMemeSound(key, card);
        }
      });
    });
  }

  /* ---------- видео «Династия» ---------- */

  const dynastyBtn = document.getElementById('dynastyBtn');
  const mediaModal = document.getElementById('mediaModal');
  const mediaVideo = document.getElementById('mediaVideo');
  const mediaClose = document.getElementById('mediaClose');

  function openMediaModal() {
    if (!mediaModal) return;
    mediaModal.hidden = false;
    document.body.classList.add('modal-open');
    if (mediaVideo) {
      try { mediaVideo.currentTime = 0; } catch (e) { /* метаданные ещё не загружены */ }
      const promise = mediaVideo.play();
      if (promise && typeof promise.catch === 'function') promise.catch(() => {});
    }
    if (mediaClose) mediaClose.focus();
  }

  function closeMediaModal() {
    if (!mediaModal || mediaModal.hidden) return;
    mediaModal.hidden = true;
    document.body.classList.remove('modal-open');
    if (mediaVideo) {
      try { mediaVideo.pause(); } catch (e) { /* уже остановлено */ }
    }
    if (dynastyBtn) dynastyBtn.focus();
  }

  if (dynastyBtn) dynastyBtn.addEventListener('click', openMediaModal);

  // клик по тёмной области за кадром закрывает видео
  if (mediaModal) {
    mediaModal.addEventListener('click', (e) => {
      if (e.target === mediaModal) closeMediaModal();
    });
  }

  if (mediaClose) mediaClose.addEventListener('click', closeMediaModal);

  // клик по кадру ставит видео на паузу / продолжает, как и у основного видео
  if (mediaVideo) {
    mediaVideo.addEventListener('click', () => {
      if (mediaVideo.paused) {
        const promise = mediaVideo.play();
        if (promise && typeof promise.catch === 'function') promise.catch(() => {});
      } else {
        mediaVideo.pause();
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && mediaModal && !mediaModal.hidden) closeMediaModal();
  });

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
  initMemeSounds();

  /* ======================= попытка закрыть вкладку ======================= */

  window.addEventListener('beforeunload', (e) => {
    // браузер покажет своё стандартное окно «Покинуть страницу?»
    e.preventDefault();
    e.returnValue = '';
  });
})();
