import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

export interface MediaState {
  title: string;
  artist: string;
  playing: boolean;
  canToggle: boolean;
  canNext: boolean;
  canPrevious: boolean;
}

const COMMANDS = ['toggle', 'next', 'previous'];

export function startMedia(onState: (state: MediaState) => void) {
  // PowerShell не читает файлы внутри asar, поэтому скрипт лежит рядом с архивом.
  const script = join(import.meta.dirname, '..', 'static', 'media.ps1').replace('app.asar', 'app.asar.unpacked');
  const powershell = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const child = spawn(
    powershell,
    ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] },
  );
  // Без PowerShell остаётся пустой плеер, таймер продолжает работать.
  child.on('error', (error) => console.error('Медиа недоступно:', error.message));
  child.stdin.on('error', () => {});
  createInterface({ input: child.stdout }).on('line', (line) => onState(JSON.parse(line) as MediaState));

  return {
    send(command: string) {
      if (COMMANDS.includes(command) && child.stdin.writable) child.stdin.write(`${command}\n`);
    },
    stop: () => child.stdin.end(),
  };
}
