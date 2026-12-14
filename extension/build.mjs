import { build } from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';

const distDir = path.resolve('dist');
await fs.rm(distDir, { recursive: true, force: true });
await fs.mkdir(path.join(distDir, 'popup'), { recursive: true });
await fs.mkdir(path.join(distDir, 'background'), { recursive: true });
await fs.mkdir(path.join(distDir, 'content'), { recursive: true });

await Promise.all([
  build({
    entryPoints: ['src/background/service-worker.ts'],
    bundle: true,
    format: 'esm',
    target: 'chrome120',
    outfile: 'dist/background/service-worker.js',
  }),
  build({
    entryPoints: ['src/content/content.ts'],
    bundle: true,
    format: 'iife',
    target: 'chrome120',
    outfile: 'dist/content/content.js',
  }),
  build({
    entryPoints: ['src/popup/popup.ts'],
    bundle: true,
    format: 'esm',
    target: 'chrome120',
    outfile: 'dist/popup/popup.js',
  }),
]);

await Promise.all([
  fs.copyFile('manifest.json', 'dist/manifest.json'),
  fs.copyFile('src/popup/popup.html', 'dist/popup/popup.html'),
  fs.copyFile('src/popup/popup.css', 'dist/popup/popup.css'),
]);

console.log('Chrome extension built into extension/dist/');
