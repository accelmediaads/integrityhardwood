/**
 * Runs Gradle assembleDebug with JAVA_HOME pointed at Android Studio's JBR
 * when needed, then copies the APK into releases/.
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const isWin = process.platform === 'win32'

const jbrCandidates = [
  process.env.JAVA_HOME,
  path.join(process.env.ProgramFiles ?? '', 'Android', 'Android Studio', 'jbr'),
  path.join(
    process.env.LOCALAPPDATA ?? '',
    'Programs',
    'Android',
    'Android Studio',
    'jbr',
  ),
].filter(Boolean)

if (!process.env.JAVA_HOME || !existsSync(process.env.JAVA_HOME)) {
  const found = jbrCandidates.find(
    (dir) => dir && existsSync(path.join(dir, 'bin', isWin ? 'java.exe' : 'java')),
  )
  if (found) {
    process.env.JAVA_HOME = found
    process.env.PATH = `${path.join(found, 'bin')}${path.delimiter}${process.env.PATH}`
  }
}

const gradlew = path.join(root, 'android', isWin ? 'gradlew.bat' : 'gradlew')
const gradle = spawnSync(gradlew, ['assembleDebug'], {
  cwd: path.join(root, 'android'),
  stdio: 'inherit',
  env: process.env,
  shell: isWin,
})

if (gradle.status !== 0) {
  process.exit(gradle.status ?? 1)
}

const copy = spawnSync(process.execPath, [path.join(root, 'scripts', 'copy-apk.mjs')], {
  cwd: root,
  stdio: 'inherit',
})
process.exit(copy.status ?? 1)
