import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startMedia, type MediaState } from './media.js';

// Работает и там, где ничего не играет: скрипт обязан прислать хотя бы пустое состояние.
test('мост к медиа Windows присылает состояние', { timeout: 30_000 }, async () => {
  let media!: ReturnType<typeof startMedia>;
  const state = await new Promise<MediaState>((resolve) => { media = startMedia(resolve); });
  media.stop();
  assert.equal(typeof state.title, 'string');
  for (const key of ['playing', 'canToggle', 'canNext', 'canPrevious'] as const) {
    assert.equal(typeof state[key], 'boolean', key);
  }
});
