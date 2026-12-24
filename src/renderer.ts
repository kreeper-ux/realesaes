import { formatTime, modeFor } from './state.js';

declare const island: {
  setInteractive(on: boolean): void;
  onStartTimer(start: (minutes: number) => void): void;
};

const $ = (id: string) => document.getElementById(id)!;
const zone = $('zone');

let hover = false;

// --- Таймер ---
let endsAt = 0; // 0 — таймер не запущен
let finished = false;
let tick: ReturnType<typeof setInterval> | undefined;

function startTimer(minutes: number) {
  clearInterval(tick);
  finished = false;
  endsAt = Date.now() + minutes * 60_000;
  tick = setInterval(() => {
    if (Date.now() >= endsAt) {
      stopTimer();
      finished = true;
    }
    render();
  }, 250);
  render();
}

function stopTimer() {
  clearInterval(tick);
  endsAt = 0;
  finished = false;
}

// --- Медиа ---
// shortcut: демо-список вместо системного плеера, заменить на Windows SMTC (GlobalSystemMediaTransportControls)
const tracks = ['Первый демо-трек', 'Второй демо-трек', 'Третий демо-трек'];
let track = 0;
let playing = false;

function skip(step: number) {
  track = (track + step + tracks.length) % tracks.length;
  render();
}

// --- Отрисовка ---
function render() {
  const running = endsAt > 0;
  const time = running ? formatTime(endsAt - Date.now()) : '';
  const mode = modeFor({ hover, alert: finished, active: running || playing });

  zone.dataset.mode = mode;
  $('compact').inert = mode !== 'compact';
  $('expanded').inert = mode !== 'expanded';

  $('compact-track').textContent = playing ? tracks[track] : 'Таймер';
  $('compact-time').textContent = time;

  $('track').textContent = tracks[track];
  $('play').setAttribute('aria-label', playing ? 'Пауза' : 'Играть');
  $('play').dataset.playing = String(playing);

  $('presets').hidden = running || finished;
  $('countdown').hidden = !running && !finished;
  $('time').textContent = finished ? 'Время вышло' : time;
  $('stop').textContent = finished ? 'Готово' : 'Сбросить';
}

// --- Мышь ---
// Пауза перед раскрытием, чтобы капсула не выскакивала от случайно пролетевшего курсора.
let pending: ReturnType<typeof setTimeout> | undefined;
let target = false;

function setHover(next: boolean) {
  if (next === target) return;
  target = next;
  clearTimeout(pending);
  pending = setTimeout(() => {
    hover = next;
    island.setInteractive(next);
    render();
  }, 150);
}

document.addEventListener('mousemove', (e) => setHover(zone.contains(e.target as Node)));
document.documentElement.addEventListener('mouseleave', () => setHover(false));

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-minutes]')) {
  button.addEventListener('click', () => startTimer(Number(button.dataset.minutes)));
}
$('stop').addEventListener('click', () => { stopTimer(); render(); });
$('play').addEventListener('click', () => { playing = !playing; render(); });
$('prev').addEventListener('click', () => skip(-1));
$('next').addEventListener('click', () => skip(1));
island.onStartTimer(startTimer);

render();
