import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('island', {
  setInteractive: (on: boolean) => ipcRenderer.send('interactive', on),
  onStartTimer: (start: (minutes: number) => void) =>
    ipcRenderer.on('start-timer', (_event, minutes: number) => start(minutes)),
});
