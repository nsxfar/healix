import { defineConfig, devices } from '@playwright/test';
import path from 'path';

/**
 * Healix Playwright Configuration
 *
 * This configuration is optimized for autonomous testing with:
 * - HTML reporting for detailed test analysis
 * - Full tracing enabled for debugging AI decisions
 * - Video capture on failure for visual debugging
 * - Screenshot capture on failure for evidence collection
 */
export default defineConfig({
  // Test directory
  testDir: './tests',

  // Global setup to load memory before tests
  globalSetup: path.join(__dirname, 'src/utils/global-setup.ts'),

  // Maximum time one test can run (extended for AI reasoning)
  timeout: 300000,

  // Expect timeout for assertions
  expect: {
    timeout: 20000,
  },

  // Run tests in files in parallel
  fullyParallel: false,

  // Fail the build on CI if you accidentally left test.only in the source code
  forbidOnly: !!process.env.CI,

  // Retry on CI only
  retries: process.env.CI ? 2 : 0,

  // Limit parallel workers for AI-driven tests
  workers: 1,

  // Reporter configuration - HTML for detailed evidence
  reporter: [['html']],

  // Shared settings for all projects
  use: {
    // Base URL for relative navigation
    baseURL: process.env.BASE_URL || 'https://example.com',

    // Force English locale and language
    locale: 'en-US',

    // Enable tracing for all tests - critical for debugging AI decisions
    trace: 'on',

    // Capture video on failure - evidence for failed AI actions
    video: 'on', //'retain-on-failure',

    // Capture screenshot - 'on' for every test, 'only-on-failure', or 'off'
    screenshot: 'on',

    // Viewport settings
    viewport: { width: 1280, height: 720 },

    // Action timeout
    actionTimeout: 30000,

    // Navigation timeout
    navigationTimeout: 50000,

    // Ignore HTTPS errors for testing environments
    ignoreHTTPSErrors: true,
  },

  // Configure projects for major browsers
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Show cursor and click effects for better video debugging
        launchOptions: {
          args: ['--enable-features=PointerLockOptions'],
        },
        contextOptions: {
          // Inject CSS to visualize cursor and clicks
          bypassCSP: true,
        },
      },
    },
  ],

  // Output folder for test artifacts
  outputDir: 'test-results/',
});

