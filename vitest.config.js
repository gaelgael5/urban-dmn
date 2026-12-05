import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';

// In the development container a Chromium matching the pre-installed
// Playwright lives at a fixed path; CI installs browsers the normal way.
const executablePath = process.env.CHROMIUM_EXECUTABLE_PATH || undefined;

export default defineConfig({
  // Dependencies optimized up front: discovered one test file at a
  // time, Vite re-optimizes in the middle of the run and the browser
  // iframes of the next files never become ready (seen on a cold
  // cache — the CI's case).
  optimizeDeps: {
    include: [
      'react', 'react-dom', 'react-dom/client', 'react/jsx-runtime',
      'reactflow', '@kie-tools/dmn-marshaller',
      '@kie-tools/dmn-marshaller/dist/normalization/normalize'
    ]
  },
  test: {
    // The DMN marshaller needs DOMParser and the editor needs a real
    // layout engine: every test runs in a browser.
    include: [ 'test/browser/**/*.spec.js' ],
    testTimeout: 30000,
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      provider: playwright({
        launchOptions: {
          executablePath,
          args: [ '--no-sandbox' ]
        }
      }),
      instances: [
        { browser: 'chromium' }
      ]
    }
  }
});
