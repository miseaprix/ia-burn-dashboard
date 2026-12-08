import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { zstdCompressSync } from 'node:zlib';
import { codexRequests } from '../../scripts/import-model-requests.mjs';
import { logRootsStatus } from '../src/config/local-profile-roots.js';
import { codexMonitorTimeline } from '../src/integrations/codex-monitor-timeline.js';
import { collectLocal, localProfiles } from '../src/integrations/local.js';
import { logLines } from '../src/storage/log-lines.js';
import { closeStateStores } from '../src/storage/state-store.js';

const id = '12345678-1234-1234-1234-123456789abc';
const session = (sessionId, second, tokens) => [
  ['session_meta', { id: sessionId, cwd: '/tmp/été x' }],
  ['turn_context', { turn_id: 't', model: 'gpt-5' }],
  ['event_msg', { type: 'token_count', info: {
    last_token_usage: { input_tokens: tokens, output_tokens: 0, total_tokens: tokens },
    total_token_usage: { input_tokens: tokens, output_tokens: 0, total_tokens: tokens } } }],
  ['event_msg', { type: 'task_complete', turn_id: 't' }],
].map(([type, payload], i) => JSON.stringify({ type, payload,
  timestamp: new Date(Date.UTC(2026, 10, 7, 12, 0, second + i)).toISOString() })).join('\n') + '\n';

test('compressed Codex sessions are read everywhere and never counted twice', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'burn-codex-zst-'));
  const previous = { ...process.env };
  t.after(async () => { closeStateStores(); process.env = previous; await rm(root, { recursive: true, force: true }); });
  Object.assign(process.env, { STATE_DIR: path.join(root, 'state'), CLAUDE_CONFIG_DIR: path.join(root, 'claude'), CODEX_HOME: path.join(root, 'codex') });
  const dir = path.join(root, 'codex/sessions');
  await mkdir(dir, { recursive: true });
  const plain = path.join(dir, `rollout-a-${id}.jsonl`);
  const tokens = async () => {
    await collectLocal();
    return localProfiles().find(p => p.harness === 'codex').rows.reduce((sum, row) => sum + row.tokens, 0);
  };

  await writeFile(plain, session(id, 0, 100));
  assert.equal(await tokens(), 100);
  await writeFile(plain + '.zst', zstdCompressSync(session(id, 0, 100)));
  assert.equal(await tokens(), 100, 'both copies present');
  await unlink(plain);
  assert.equal(await tokens(), 100, 'compressed after collection');
  await writeFile(path.join(dir, 'rollout-b.jsonl.zst'), zstdCompressSync(session('other', 30, 7)));
  assert.equal(await tokens(), 107, 'compressed before collection');

  assert.equal((await logRootsStatus()).personal.codex[0].hasLogs, true);
  assert.equal((await codexMonitorTimeline({ id, harness: 'codex', dataset: 'personal' }, 0, 10)).totalEvents, 1);
  assert.equal((await Array.fromAsync(codexRequests({ 'codex-log': plain + '.zst' }))).length, 1);

  // A damaged archive is reported to the reader and does not stop the collection.
  const damaged = path.join(dir, 'rollout-c.jsonl.zst');
  await writeFile(damaged, zstdCompressSync(session('damaged', 50, 9)).subarray(0, 60));
  await assert.rejects(Array.fromAsync(logLines(damaged)));
  assert.equal(await tokens(), 107);
});
