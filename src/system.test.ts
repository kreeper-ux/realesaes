import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { startSystem, type SystemState } from './system.js';

// Работает и там, где ничего не играет: скрипт обязан прислать хотя бы пустое состояние.
// Записи о микрофоне и камере берутся из временного раздела реестра, сами устройства не включаются.
test('мост к Windows: медиа, микрофон и камера', { timeout: 30_000 }, async () => {
  const store = `Software\\RealesaesTest-${process.pid}`;
  const add = (key: string, stop: string) =>
    execFileSync('reg', ['add', `HKCU\\${store}\\${key}`, '/v', 'LastUsedTimeStop', '/t', 'REG_QWORD', '/d', stop, '/f']);
  const running = process.execPath.replaceAll('\\', '#');
  let system: ReturnType<typeof startSystem> | undefined;
  try {
    add('microphone\\NonPackaged\\C:#gone#realesaes-crashed-app.exe', '0'); // процесса нет, запись устарела
    add(`microphone\\NonPackaged\\${running}`, '0');
    add('webcam\\Vendor.IdleApp_abc123', '133000000000000000');
    add('webcam\\Vendor.CameraApp_abc123', '0');

    const state = await new Promise<Partial<SystemState>>((resolve) => { system = startSystem(resolve, store); });
    assert.equal(typeof state.title, 'string');
    for (const key of ['playing', 'canToggle', 'canNext', 'canPrevious'] as const) {
      assert.equal(typeof state[key], 'boolean', key);
    }
    assert.match(state.microphone ?? '', /node/i);
    assert.equal(state.camera, 'CameraApp');
  } finally {
    system?.stop();
    execFileSync('reg', ['delete', `HKCU\\${store}`, '/f']);
  }
});
