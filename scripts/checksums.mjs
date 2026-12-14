// Writes release/SHA256SUMS.txt for every installer in release/, so a download can be verified.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const dir = 'release';
const files = (await readdir(dir)).filter((name) => /^ASCEND-Setup-.+\.exe$/.test(name));
if (files.length === 0) {
  console.error('No installer found in release/. Run "npm run dist" first.');
  process.exit(1);
}

const lines = [];
for (const name of files) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(join(dir, name))) hash.update(chunk);
  lines.push(`${hash.digest('hex')} *${name}`);
}
await writeFile(join(dir, 'SHA256SUMS.txt'), `${lines.join('\n')}\n`);
console.log(lines.join('\n'));
