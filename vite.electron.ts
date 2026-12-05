import { builtinModules } from 'node:module';
import { resolve } from 'node:path';
import type { InlineConfig } from 'vite';

const external = ['electron', ...builtinModules, ...builtinModules.map((name) => `node:${name}`)];

/**
 * Build configuration for the Electron main and preload processes.
 * Each is bundled into a single CommonJS file; the sandboxed preload requires this.
 */
export function electronConfig(target: 'main' | 'preload', watch: boolean): InlineConfig {
  const root = import.meta.dirname;
  return {
    configFile: false,
    root,
    logLevel: 'warn',
    ssr: { noExternal: true },
    build: {
      ssr: resolve(root, `src/${target}/index.ts`),
      outDir: resolve(root, `dist/${target}`),
      emptyOutDir: true,
      target: 'node22',
      sourcemap: watch,
      minify: false,
      watch: watch ? {} : null,
      rollupOptions: {
        external,
        output: { format: 'cjs', entryFileNames: 'index.cjs' },
      },
    },
  };
}
