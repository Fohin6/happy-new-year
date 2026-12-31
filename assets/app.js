(() => {
  'use strict';

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
    showLoader();
  });

  replayBtn.addEventListener('click', () => {
    if (loading) return;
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
