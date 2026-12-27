// Builds the plugin against the shim into test/harness/out for browser tests.
import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
const here = new URL('./', import.meta.url);
const out = new URL('./out/', here);
await mkdir(out, { recursive: true });
await build({
  stdin: {
    contents: `import Plugin from '../../src/main.js'; import * as shim from 'obsidian';
      window.shim = shim; const p = new Plugin(); window.plugin = p; window.ready = p.onload().then(() => p.openView());`,
    resolveDir: here.pathname,
  },
  bundle: true, format: 'iife', target: 'es2022',
  alias: { obsidian: new URL('./obsidian-shim.js', here).pathname },
  outfile: new URL('harness.js', out).pathname, logLevel: 'warning',
});
await copyFile(new URL('harness.html', here), new URL('index.html', out));
await copyFile(new URL('../../styles.css', here), new URL('styles.css', out));
