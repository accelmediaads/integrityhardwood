/**
 * Copies the freshly built debug APK into releases/ so it's easy to find and
 * so the LAN sync server can serve it for in-app "Check for update".
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const src = path.join(
  root,
  'android',
  'app',
  'build',
  'outputs',
  'apk',
  'debug',
  'app-debug.apk',
)
const destDir = path.join(root, 'releases')
const { version } = JSON.parse(
  readFileSync(path.join(root, 'package.json'), 'utf8'),
)
const dest = path.join(destDir, `HW-Estimator-${version}.apk`)

if (!existsSync(src)) {
  console.error(`Built APK not found at ${src}. Did the Gradle build succeed?`)
  process.exit(1)
}

mkdirSync(destDir, { recursive: true })
copyFileSync(src, dest)
console.log(`Copied APK → ${path.relative(root, dest)}`)
