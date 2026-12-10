import tailwindcss from '@tailwindcss/vite';
import { playwright } from '@vitest/browser-playwright';
import { defineProject } from 'vitest/config';

// Screens run in a real Chromium, styled as in the app: the virtual list needs real sizes.
export default defineProject({
  plugins: [tailwindcss()],
  // Bundled before the first test: discovered later, they would reload the run with a second React.
  optimizeDeps: {
    include: [
      'react',
      'react/jsx-dev-runtime',
      'react-dom/client',
      'vitest-browser-react',
      '@tanstack/react-query',
      '@tanstack/react-router',
      '@tanstack/react-virtual',
      'lucide-react',
      'zod',
      '@zxcvbn-ts/core',
      '@zxcvbn-ts/language-common',
      '@zxcvbn-ts/language-fr',
    ],
  },
  test: {
    browser: {
      enabled: true,
      provider: playwright({
        // Scrollbars take room, as on Windows, Linux or a Mac used with a mouse: Playwright hides
        // them by default, and with them what goes wrong as they show or go.
        launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] },
        // Dates and lists are formatted for a French user in Paris, whatever machine runs the tests.
        contextOptions: { locale: 'fr-FR', timezoneId: 'Europe/Paris' },
      }),
      headless: true,
      instances: [{ browser: 'chromium' }],
      viewport: { width: 1440, height: 900 },
      screenshotFailures: false,
    },
  },
});
