import { defineConfig, exports } from 'cf/config'
import * as entrypoint from './src/worker.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'sunrise',
    compatibilityDate: '2026-12-17',
    workersDev: true,
    previewUrls: false,
    entrypoint,
    assets: { notFoundHandling: 'single-page-application', runWorkerFirst: ['/ws', '/api/*'] },
    exports: {
      Room: exports.durableObject({ storage: 'sqlite' }),
      WishBook: exports.durableObject({ storage: 'sqlite' }),
    },
  },
})
