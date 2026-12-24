import { devicesLabel, formatTime, modeFor } from './state.js';
import type { SystemState } from './system.js';

declare const island: {
  setInteractive(on: boolean): void;
  sendMedia(command: 'toggle' | 'next' | 'previous'): void;
  onSystem(update: (changes: Partial<SystemState>) => void): void;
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

// --- Музыка, микрофон и камера ---
let system: SystemState = {
  title: '', artist: '', playing: false, canToggle: false, canNext: false, canPrevious: false,
  cover: '', microphone: '', camera: '',
};

// Прежняя обложка остаётся на месте, пока новая не загрузится; битая картинка скрывается.
const cover = $('cover') as HTMLImageElement;
cover.addEventListener('load', () => { cover.hidden = false; });
cover.addEventListener('error', () => { cover.hidden = true; });

function showCover(url: string) {
  if (url) cover.src = url;
  else { cover.hidden = true; cover.removeAttribute('src'); }
}

// --- Отрисовка ---
function render() {
  const running = endsAt > 0;
  const time = running ? formatTime(endsAt - Date.now()) : '';
  const { microphone, camera } = system;
  const inUse = microphone !== '' || camera !== '';
  const mode = modeFor({ hover, alert: finished, active: running || system.playing || inUse });

  zone.dataset.mode = mode;
  zone.dataset.devices = String(inUse);
  $('compact').inert = mode !== 'compact';
  $('expanded').inert = mode !== 'expanded';

  for (const el of document.querySelectorAll('.mic')) el.toggleAttribute('hidden', !microphone);
  for (const el of document.querySelectorAll('.cam')) el.toggleAttribute('hidden', !camera);
  $('devices-label').textContent = devicesLabel(microphone, camera);

  $('compact-track').textContent = system.playing
    ? system.title || 'Музыка'
    : microphone || camera || 'Таймер';
  $('compact-time').textContent = time;

  $('track').textContent = system.title || (system.canToggle ? 'Без названия' : 'Ничего не играет');
  $('artist').textContent = system.artist;
  button('play').setAttribute('aria-label', system.playing ? 'Пауза' : 'Играть');
  button('play').dataset.playing = String(system.playing);
  button('play').disabled = !system.canToggle;
  button('prev').disabled = !system.canPrevious;
  button('next').disabled = !system.canNext;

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
island.onSystem((changes) => {
  system = { ...system, ...changes };
  if (changes.cover !== undefined) showCover(changes.cover);
  render();
});
island.onStartTimer(startTimer);

render();
