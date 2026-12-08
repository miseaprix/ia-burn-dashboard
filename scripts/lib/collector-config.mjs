import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../..', import.meta.url));

// Captures, collector state and logs stay out of the repository.
export const stateDirectory = (home = homedir()) => path.join(home, '.local/state/ia-burn');

// collector.json sits next to .env; its former location is read while no project file exists.
export function collectorConfigPath(root = project, home = homedir()) {
  const current = path.join(root, 'collector.json');
  const legacy = path.join(stateDirectory(home), 'collector.json');
  return !existsSync(current) && existsSync(legacy) ? legacy : current;
}

// A custom configuration elsewhere keeps its state alongside it, so two collectors never share one.
export function collectorStatePath(configFile, root = project, home = homedir()) {
  const directory = path.dirname(path.resolve(configFile));
  return path.join(directory === path.resolve(root) ? stateDirectory(home) : directory, 'collector-state.json');
}
