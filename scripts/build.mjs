import { build } from 'vite';
import { electronConfig } from '../vite.electron.ts';

await build();
await build(electronConfig('main', false));
await build(electronConfig('preload', false));
console.log('Build complete: dist/');
