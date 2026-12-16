import { defineConfig } from '@playwright/test'

const port = Number(process.env.TEST_PORT || 4191)
const baseURL = 'http://127.0.0.1:' + port + '/qr-koumiao/'
const browsers = (process.env.BROWSERS || 'chromium').split(',')
export default defineConfig({
  testDir: './tests', timeout: 35_000, expect: {timeout: 5_000},
  fullyParallel: false, workers: 2,
  reporter: 'list', use: {baseURL, locale:'zh-TW', viewport:{width:1366,height:800}},
  projects: browsers.map(name=>({name, use:{browserName:name}})),
  globalSetup: './tests/setup.mjs'
})
