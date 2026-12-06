import { defineConfig } from 'vitest/config'

import { testDatabaseUrl } from './tests/global-setup.ts'

export default defineConfig({
  test: {
    globals: true,
    env: { JWT_SECRET: 'test-secret', DATABASE_URL: testDatabaseUrl },
    globalSetup: 'tests/global-setup.ts',
    setupFiles: 'tests/setup.ts',
  },
})
