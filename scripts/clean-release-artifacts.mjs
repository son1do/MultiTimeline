import * as fs from 'node:fs/promises';
import * as path from 'node:path';

const releaseDir = path.resolve('release');

try {
  const entries = await fs.readdir(releaseDir, { withFileTypes: true });
  const targets = entries
    .filter(
      (entry) =>
        entry.isFile() && /\.(?:exe|blockmap)$/i.test(entry.name)
    )
    .map((entry) => path.join(releaseDir, entry.name));

  await Promise.all(targets.map((filePath) => fs.unlink(filePath).catch(() => {})));
  if (targets.length > 0) {
    console.log(`Cleaned ${targets.length} stale release artifact(s) in release/`);
  }
} catch {
  // release/ does not exist yet
}
