import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('island', {
  setInteractive: (on: boolean) => ipcRenderer.send('interactive', on),
  sendMedia: (command: string) => ipcRenderer.send('media-command', command),
  onSystem: (update: (state: unknown) => void) =>
    ipcRenderer.on('system-state', (_event, state) => update(state)),
  onStartTimer: (start: (minutes: number) => void) =>
    ipcRenderer.on('start-timer', (_event, minutes: number) => start(minutes)),
});
