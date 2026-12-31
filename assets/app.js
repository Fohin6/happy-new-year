(() => {
  'use strict';

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ======================= снег ======================= */

  const snowCanvas = document.getElementById('snow');
  const sctx = snowCanvas.getContext('2d');
  let flakes = [];
  let sw = 0;
  let sh = 0;

  function makeFlakes() {
    const count = Math.round(Math.min(150, Math.max(45, sw / 9)));
    flakes = Array.from({ length: count }, () => ({
      x: Math.random() * sw,
      y: Math.random() * sh,
      r: Math.random() * 1.8 + 0.7,
      speed: Math.random() * 0.45 + 0.22,
      drift: Math.random() * 0.5 - 0.25,
      phase: Math.random() * Math.PI * 2,
      alpha: Math.random() * 0.5 + 0.3
    }));
  }

  function resizeSnow() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    sw = window.innerWidth;
    sh = window.innerHeight;
    snowCanvas.width = Math.round(sw * dpr);
    snowCanvas.height = Math.round(sh * dpr);
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    makeFlakes();
    if (reduceMotion) drawSnow(0);
  }

  function drawSnow(now) {
    sctx.clearRect(0, 0, sw, sh);
    for (const f of flakes) {
      if (!reduceMotion) {
        f.y += f.speed * (0.6 + f.r / 2.2);
        f.x += f.drift + Math.sin(now / 1400 + f.phase) * 0.22;
        if (f.y > sh + 6) { f.y = -6; f.x = Math.random() * sw; }
        if (f.x > sw + 6) f.x = -6;
        if (f.x < -6) f.x = sw + 6;
      }
      // серая тень + белая снежинка, чтобы снег было видно на светлом фоне
      sctx.beginPath();
      sctx.arc(f.x, f.y + 0.8, f.r + 1.1, 0, Math.PI * 2);
      sctx.fillStyle = 'rgba(88, 97, 112, 0.26)';
      sctx.fill();

      sctx.beginPath();
      sctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      sctx.fillStyle = 'rgba(255,255,255,' + f.alpha + ')';
      sctx.fill();
    }
    if (!reduceMotion) requestAnimationFrame(drawSnow);
  }

  resizeSnow();
  if (!reduceMotion) requestAnimationFrame(drawSnow);
  window.addEventListener('resize', resizeSnow);

  /* ======================= гирлянда ======================= */

  (function buildGarland() {
    const svg = document.getElementById('garland');
    if (!svg) return;

    const NS = 'http://www.w3.org/2000/svg';
    const colors = ['#e5485f', '#e6a817', '#2fae7a', '#e8743b', '#c9913a'];

    const wire = document.createElementNS(NS, 'path');
    wire.setAttribute('d', 'M0 8 Q150 72 300 8 Q450 72 600 8 Q750 72 900 8 Q1050 72 1200 8');
    wire.setAttribute('fill', 'none');
    wire.setAttribute('stroke', 'rgba(88, 95, 106, 0.45)');
    wire.setAttribute('stroke-width', '2');
    wire.setAttribute('stroke-linecap', 'round');
    svg.appendChild(wire);

    // точки на каждой дуге: [смещение по X, высота]
    const spots = [[45, 24], [90, 35], [150, 40], [210, 35], [255, 24]];
    let n = 0;

    for (let s = 0; s < 4; s++) {
      for (const [dx, y] of spots) {
        const cx = s * 300 + dx;
        const cy = y + 7;
        const g = document.createElementNS(NS, 'g');
        g.setAttribute('style', '--c:' + colors[n % colors.length] + ';--d:' + (n * 0.23).toFixed(2) + 's');

        const cap = document.createElementNS(NS, 'rect');
        cap.setAttribute('x', cx - 3.2);
        cap.setAttribute('y', cy - 9);
        cap.setAttribute('width', 6.4);
        cap.setAttribute('height', 6);
        cap.setAttribute('rx', 1.6);
        cap.setAttribute('fill', '#5b626d');

        const halo = document.createElementNS(NS, 'circle');
        halo.setAttribute('cx', cx);
        halo.setAttribute('cy', cy);
        halo.setAttribute('r', 12);
        halo.setAttribute('class', 'halo');

        const bulb = document.createElementNS(NS, 'circle');
        bulb.setAttribute('cx', cx);
        bulb.setAttribute('cy', cy);
        bulb.setAttribute('r', 6);
        bulb.setAttribute('class', 'bulb');

        g.append(cap, halo, bulb);
        svg.appendChild(g);
        n++;
      }
    }
  })();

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
      });
    }
  }

  function showLoader() {
    intro.hidden = true;
    replay.hidden = true;
    loader.hidden = false;
    screen.classList.remove('replay');

    runFakeLoading(() => {
      // на телефонах разворачиваем экран на всю ширину
      const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      if (coarse && typeof screen.requestFullscreen === 'function') {
        screen.requestFullscreen().catch(() => {});
      }
      startPlayback();
    });
  }

  openBtn.addEventListener('click', showLoader);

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
