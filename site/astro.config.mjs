import { defineConfig } from 'astro/config';

// One self-contained page: CSS and scripts are inlined and every link is relative,
// so the same file works at shihaanhussain.github.io/odysseus/ and at odysseus.click/.
export default defineConfig({
  outDir: './dist',
  build: { inlineStylesheets: 'always', format: 'file' },
  devToolbar: { enabled: false },
  // the films and pictures live in the repo's docs/ folder: served in dev, never copied at build
  publicDir: process.argv.includes('dev') || process.argv.includes('preview') ? '../docs' : './public',
  vite: { build: { assetsInlineLimit: 0 } },
});
