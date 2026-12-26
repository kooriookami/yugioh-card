import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vite';
import { cardTestFixtures } from '../packages/src/card/__tests__/browser/server.mjs';
import { jpSpacingTestFixtures } from '../packages/src/compress-text/__tests__/browser/jp-spacing-server.mjs';
import { layoutTestFixtures } from '../tools/perf/browser-server.mjs';
import { atlasGuide } from '../tools/svg-atlas/kit/guide.mjs';
import projectConfig from '../vite.config.js';

export default defineConfig(environment => mergeConfig(projectConfig(environment), {
  root: fileURLToPath(new URL('../', import.meta.url)),
  cacheDir: 'node_modules/.cache/test-pages/vite',
  resolve: { dedupe: ['vue'] },
  optimizeDeps: {
    entries: ['play/index.html', '**/__tests__/browser/*.html', 'tools/perf/browser.html'],
    // 编辑器和独立消费项目必须各自解析本地库，不能共用预构建的其中一份。
    exclude: ['yugioh-card'],
    force: true,
  },
  server: { host: '127.0.0.1', port: 5175, open: '/test-pages/' },
  plugins: [
    cardTestFixtures(),
    jpSpacingTestFixtures(),
    layoutTestFixtures(),
    atlasGuide(),
    {
      name: 'test-page-entry',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url !== '/') return next();
          res.writeHead(302, { Location: '/test-pages/' }).end();
        });
      },
    },
  ],
}));
