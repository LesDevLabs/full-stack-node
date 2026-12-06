import 'dotenv/config'
import { execSync, type ExecSyncOptions } from 'node:child_process'

const url = new URL(process.env.DATABASE_URL!)
url.pathname = '/announcements_test'
export const testDatabaseUrl = url.href

export default () => {
  const options: ExecSyncOptions = {
    env: { ...process.env, DATABASE_URL: testDatabaseUrl },
    stdio: ['pipe', 'ignore', 'inherit'],
  }
  execSync('npx prisma migrate deploy', options)
  execSync('npx prisma db execute --stdin', {
    ...options,
    input: 'TRUNCATE "Announcement", "RefreshToken", "User"',
  })
}
