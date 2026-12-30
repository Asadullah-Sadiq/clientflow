import { defineConfig } from '@playwright/test';

export default defineConfig({
    testMatch: '**/website.spec.js',
    use: { baseURL: 'http://127.0.0.1:4179', channel: 'msedge' },
    webServer: {
        command: 'npm run dev -- --host 127.0.0.1 --port 4179 --strictPort',
        url: 'http://127.0.0.1:4179',
        reuseExistingServer: false,

    }
})