import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { collectorConfigPath, collectorStatePath, stateDirectory } from '../../scripts/lib/collector-config.mjs';

test('collector.json defaults to the project, falls back to the former location and keeps the same state', t => {
  const base = mkdtempSync(path.join(tmpdir(), 'burn-collector-config-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, 'project');
  const home = path.join(base, 'home');
  mkdirSync(root);
  mkdirSync(stateDirectory(home), { recursive: true });
  const current = path.join(root, 'collector.json');
  const legacy = path.join(stateDirectory(home), 'collector.json');

  assert.equal(collectorConfigPath(root, home), current);
  writeFileSync(legacy, '{}');
  assert.equal(collectorConfigPath(root, home), legacy);
  writeFileSync(current, '{}');
  assert.equal(collectorConfigPath(root, home), current);

  // Moving the file must not reset the capture positions.
  assert.equal(collectorStatePath(current, root, home), collectorStatePath(legacy, root, home));
  assert.equal(collectorStatePath(path.join(base, 'other.json'), root, home), path.join(base, 'collector-state.json'));
});
