export type Mode = 'idle' | 'compact' | 'expanded';

export function modeFor(s: { hover: boolean; alert: boolean; active: boolean }): Mode {
  if (s.hover || s.alert) return 'expanded';
  return s.active ? 'compact' : 'idle';
}

export function formatTime(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function devicesLabel(microphone: string, camera: string): string {
  if (microphone && microphone === camera) return `Микрофон и камера: ${microphone}`;
  if (microphone && camera) return `Микрофон: ${microphone}, камера: ${camera}`;
  if (microphone) return `Микрофон: ${microphone}`;
  return camera && `Камера: ${camera}`;
}
