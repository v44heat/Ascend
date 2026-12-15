// Checks the files in release/ before they are uploaded to a GitHub release.
// ASCEND updates itself by reading latest.yml from the newest release, so a missing or wrong file
// here would break updates for everyone who has already installed.
//   npm run release:verify
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { load } = createRequire(import.meta.url)('js-yaml');

/** Returns a list of problems. An empty list means the folder is ready to upload. */
export function verifyRelease(dir, version) {
  const problems = [];
  const installerName = `ASCEND-Setup-${version}.exe`;
  const installer = join(dir, installerName);

  if (!existsSync(installer)) {
    problems.push(`${installerName} is missing. Run "npm run dist".`);
  }
  if (!existsSync(`${installer}.blockmap`)) {
    problems.push(`${installerName}.blockmap is missing. Updates need it to download less.`);
  }
  if (!existsSync(join(dir, 'SHA256SUMS.txt'))) {
    problems.push('SHA256SUMS.txt is missing. Run "npm run release:checksums".');
  } else if (existsSync(installer)) {
    const sums = readFileSync(join(dir, 'SHA256SUMS.txt'), 'utf8');
    const hex = createHash('sha256').update(readFileSync(installer)).digest('hex');
    if (!sums.includes(`${hex} *${installerName}`)) {
      problems.push(
        'SHA256SUMS.txt does not match the installer. Run "npm run release:checksums".',
      );
    }
  }

  const manifestPath = join(dir, 'latest.yml');
  if (!existsSync(manifestPath)) {
    problems.push('latest.yml is missing. Installed copies look for it to find updates.');
    return problems;
  }
  let manifest;
  try {
    manifest = load(readFileSync(manifestPath, 'utf8'));
  } catch {
    problems.push('latest.yml cannot be read.');
    return problems;
  }
  if (manifest?.version !== version) {
    problems.push(
      `latest.yml says version ${manifest?.version}, but package.json says ${version}.`,
    );
  }
  if (manifest?.path !== installerName) {
    problems.push(`latest.yml points at ${manifest?.path}, not ${installerName}.`);
  }
  const entry = manifest?.files?.find((file) => file?.url === installerName);
  if (!entry) {
    problems.push(`latest.yml does not list ${installerName}.`);
  } else if (existsSync(installer)) {
    const base64 = createHash('sha512').update(readFileSync(installer)).digest('base64');
    if (entry.sha512 !== base64 || manifest.sha512 !== base64) {
      problems.push('The checksum in latest.yml does not match the installer. Rebuild it.');
    }
    if (entry.size !== statSync(installer).size) {
      problems.push('The size in latest.yml does not match the installer.');
    }
  }
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  const problems = verifyRelease('release', version);
  if (problems.length > 0) {
    console.error(`Release ${version} is not ready:\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  console.log(
    `Release ${version} is ready to upload: installer, blockmap, latest.yml and checksums agree.`,
  );
}
