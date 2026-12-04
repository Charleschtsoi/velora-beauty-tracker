const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: [
      'dist/**',
      'web-build/**',
      'supabase/**',
      'artifacts/**',
      'playwright-report/**',
      'test-results/**',
      'scripts/**',
      'e2e/**',
      'playwright.config.ts',
    ],
  },
]);
