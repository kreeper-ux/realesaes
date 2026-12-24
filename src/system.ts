import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

export interface SystemState {
  title: string;
  artist: string;
  playing: boolean;
  canToggle: boolean;
  canNext: boolean;
  canPrevious: boolean;
  /** Обложка в виде data: URL или пустая строка. */
  cover: string;
  /** Программа, которая сейчас использует устройство, или пустая строка. */
  microphone: string;
  camera: string;
}

const COMMANDS = ['toggle', 'next', 'previous'];

export function startSystem(onState: (changes: Partial<SystemState>) => void, consentStore?: string) {
  // PowerShell не читает файлы внутри asar, поэтому скрипт лежит рядом с архивом.
  const script = join(import.meta.dirname, '..', 'static', 'system.ps1').replace('app.asar', 'app.asar.unpacked');
  const powershell = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const child = spawn(
    powershell,
    ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script,
      ...(consentStore ? ['-ConsentStore', consentStore] : [])],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] },
  );
  // Без PowerShell нет плеера и индикатора, таймер продолжает работать.
  child.on('error', (error) => console.error('Данные Windows недоступны:', error.message));
  child.stdin.on('error', () => {});
  createInterface({ input: child.stdout }).on('line', (line) => onState(JSON.parse(line) as Partial<SystemState>));

  return {
    send(command: string) {
      if (COMMANDS.includes(command) && child.stdin.writable) child.stdin.write(`${command}\n`);
    },
    stop: () => child.stdin.end(),
  };
}
