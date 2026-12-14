import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// The release settings are what decide where ASCEND installs and what an uninstall leaves behind,
// so they are pinned here. A change to any of them is a deliberate decision, not an accident.
const root = join(__dirname, '..', '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
interface BuilderConfig {
  appId: string;
  productName: string;
  publish: unknown;
  win: { icon: string; target: unknown };
  nsis: {
    oneClick: boolean;
    perMachine: boolean;
    allowToChangeInstallationDirectory: boolean;
    createDesktopShortcut: boolean;
    createStartMenuShortcut: boolean;
    deleteAppDataOnUninstall: boolean;
    installerHeaderIcon: string;
    include: string;
    artifactName: string;
  };
}
const { load } = createRequire(import.meta.url)('js-yaml') as {
  load: (text: string) => unknown;
};
const builder = load(read('electron-builder.yml')) as BuilderConfig;
const pkg = JSON.parse(read('package.json')) as {
  version: string;
  scripts: Record<string, string>;
  main: string;
};

describe('application identity', () => {
  it('names the application and gives it a stable id', () => {
    expect(builder.productName).toBe('ASCEND');
    expect(builder.appId).toBe('com.ascend.desktop');
  });

  it('uses one release version everywhere', () => {
    expect(pkg.version).toMatch(/^\d+\.\d+\.\d+$/);
    const lock = JSON.parse(read('package-lock.json')) as {
      version: string;
      packages: Record<string, { version: string }>;
    };
    expect(lock.version).toBe(pkg.version);
    expect(lock.packages['']!.version).toBe(pkg.version);
    expect(read('CHANGELOG.md')).toContain(`## ${pkg.version}`);
    expect(read('README.md')).toContain(pkg.version);
  });

  it('names the installer after the version', () => {
    expect(builder.nsis.artifactName).toBe('ASCEND-Setup-${version}.${ext}');
  });
});

describe('Windows installer', () => {
  const nsis = builder.nsis;

  it('builds a 64-bit NSIS installer', () => {
    expect(builder.win.target).toEqual([{ target: 'nsis', arch: 'x64' }]);
    expect(pkg.scripts['dist']).toContain('electron-builder --win nsis --x64');
  });

  it('lets the person choose the install folder and does not need administrator rights', () => {
    expect(nsis.oneClick).toBe(false);
    expect(nsis.allowToChangeInstallationDirectory).toBe(true);
    expect(nsis.perMachine).toBe(false);
  });

  it('adds desktop and Start menu shortcuts', () => {
    expect(nsis.createDesktopShortcut).toBe(true);
    expect(nsis.createStartMenuShortcut).toBe(true);
  });

  it('never checks for or downloads updates', () => {
    expect(builder.publish).toBeNull();
    expect(JSON.stringify(builder)).not.toMatch(/https?:\/\//);
  });
});

describe('uninstall and upgrade behaviour', () => {
  it('keeps the person’s data when ASCEND is uninstalled', () => {
    expect(builder.nsis.deleteAppDataOnUninstall).toBe(false);
  });

  it('removes the start-with-Windows entry on uninstall and nothing else', () => {
    const script = read(builder.nsis.include as string);
    expect(script).toContain('!macro customUnInstall');
    expect(script).toMatch(/DeleteRegValue HKCU ".*\\Run" "ASCEND"/);
    // Only per-user registry values are touched, and the data folder is never deleted.
    expect(script).not.toMatch(/RMDir|Delete\s+"\$APPDATA|DeleteRegKey/i);
  });

  it('keeps user data outside the install folder', () => {
    // The database, settings and backups all resolve from Electron's userData folder (%APPDATA%\ASCEND).
    const main = read('src/main/index.ts');
    expect(main).toContain("join(app.getPath('userData'), 'ascend.db')");
    expect(builder.nsis.installerHeaderIcon).toBe('build/icon.ico');
  });
});

describe('application icon', () => {
  const ico = existsSync(join(root, 'build/icon.ico'))
    ? readFileSync(join(root, 'build/icon.ico'))
    : Buffer.alloc(0);

  it('provides a Windows icon with every size the shell uses', () => {
    expect(ico.readUInt16LE(0)).toBe(0);
    expect(ico.readUInt16LE(2)).toBe(1);
    const count = ico.readUInt16LE(4);
    const sizes = Array.from({ length: count }, (_, i) => ico[6 + i * 16] || 256);
    for (const size of [16, 32, 48, 256]) expect(sizes).toContain(size);
  });

  it('provides a PNG source and points the builder at the icon', () => {
    const png = readFileSync(join(root, 'build/icon.png'));
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(png.readUInt32BE(16)).toBeGreaterThanOrEqual(256);
    expect(builder.win.icon).toBe('build/icon.ico');
  });
});
