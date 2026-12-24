import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('island', {
  setInteractive: (on: boolean) => ipcRenderer.send('interactive', on),
  sendMedia: (command: string) => ipcRenderer.send('media-command', command),
  onMedia: (update: (state: unknown) => void) =>
    ipcRenderer.on('media-state', (_event, state) => update(state)),
  onStartTimer: (start: (minutes: number) => void) =>
    ipcRenderer.on('start-timer', (_event, minutes: number) => start(minutes)),
});
