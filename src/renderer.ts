import type { MediaState } from './media.js';
import { formatTime, modeFor } from './state.js';

declare const island: {
  setInteractive(on: boolean): void;
  sendMedia(command: 'toggle' | 'next' | 'previous'): void;
  onMedia(update: (state: MediaState) => void): void;
  onStartTimer(start: (minutes: number) => void): void;
};

const $ = (id: string) => document.getElementById(id)!;
const button = (id: string) => $(id) as HTMLButtonElement;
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
let media: MediaState = { title: '', artist: '', playing: false, canToggle: false, canNext: false, canPrevious: false };

// --- Отрисовка ---
function render() {
  const running = endsAt > 0;
  const time = running ? formatTime(endsAt - Date.now()) : '';
  const mode = modeFor({ hover, alert: finished, active: running || media.playing });

  zone.dataset.mode = mode;
  $('compact').inert = mode !== 'compact';
  $('expanded').inert = mode !== 'expanded';

  $('compact-track').textContent = media.playing ? media.title || 'Музыка' : 'Таймер';
  $('compact-time').textContent = time;

  $('track').textContent = media.title || (media.canToggle ? 'Без названия' : 'Ничего не играет');
  $('artist').textContent = media.artist;
  button('play').setAttribute('aria-label', media.playing ? 'Пауза' : 'Играть');
  button('play').dataset.playing = String(media.playing);
  button('play').disabled = !media.canToggle;
  button('prev').disabled = !media.canPrevious;
  button('next').disabled = !media.canNext;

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

for (const preset of document.querySelectorAll<HTMLButtonElement>('[data-minutes]')) {
  preset.addEventListener('click', () => startTimer(Number(preset.dataset.minutes)));
}
$('stop').addEventListener('click', () => { stopTimer(); render(); });
$('play').addEventListener('click', () => island.sendMedia('toggle'));
$('prev').addEventListener('click', () => island.sendMedia('previous'));
$('next').addEventListener('click', () => island.sendMedia('next'));
island.onMedia((state) => { media = state; render(); });
island.onStartTimer(startTimer);

render();
