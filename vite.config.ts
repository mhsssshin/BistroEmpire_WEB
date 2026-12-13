import { defineConfig } from 'vite';

// AGENTS.md §1: relative paths only (CrazyGames serves the zip from a sub-path), no inlined assets,
// es2019 for older mobile browsers, no sourcemaps in the release build.
export default defineConfig({
  base: './',
  build: {
    target: 'es2019',
    assetsInlineLimit: 0,
    sourcemap: false,
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: { port: 5173 },
});
