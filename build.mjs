// Bundles src/ into main.js. Obsidian needs main.js, manifest.json and styles.css.
import { build } from 'esbuild';

await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: 'es2022',
  external: ['obsidian', 'electron'],
  outfile: 'main.js',
  logLevel: 'info',
});
