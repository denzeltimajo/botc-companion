/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** Writes a service worker that knows every built file, so the whole app works without a connection after one visit. */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const files = [
        './',
        ...Object.keys(bundle).filter((file) => file !== 'index.html' && !file.endsWith('.map')),
        ...readdirSync('public'),
      ]
        // Rarely needed letters. Cached the first time someone's name uses them.
        .filter((file) => !file.includes('latin-ext'))
        .sort();
      const version = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 10);
      const source = readFileSync('src/sw.js', 'utf8').replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

// `base: './'` keeps every asset path relative, so the same build works at
// https://<user>.github.io/<any-repo-name>/ without knowing the repo name.
export default defineConfig({
  base: './',
  plugins: [react(), offline()],
  // React and every character with icon and rules in one file: 161 kB on the wire, and used offline from then on.
  build: { target: 'es2022', chunkSizeWarningLimit: 700 },
  // Some tests play hundreds of random games. The limit is for one that hangs, and not for a slow machine.
  test: { include: ['tests/unit/**/*.test.ts'], testTimeout: 60_000 },
});
