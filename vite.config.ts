import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Two pages share one stage renderer: the controller (index.html) and the
// lightweight prompter window (display.html) you put in front of each camera.
// `base: './'` keeps every path relative so the build runs on any GitHub Pages
// URL or custom domain without edits.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    cssMinify: true,
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        display: resolve(import.meta.dirname, 'display.html'),
      },
    },
  },
});
