/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `base: './'` keeps every asset path relative, so the same build works at
// https://<user>.github.io/<any-repo-name>/ without knowing the repo name.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { target: 'es2022' },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
