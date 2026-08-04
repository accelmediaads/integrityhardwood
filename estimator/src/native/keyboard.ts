import { Keyboard } from '@capacitor/keyboard'

/**
 * Older Samsung WebViews (e.g. Galaxy S9) resize the view when the keyboard
 * opens but fail to repaint the page into the new bounds, leaving it blank.
 * Toggling the root's display flushes layout and forces a full repaint.
 */
function forceRepaint(): void {
  const root = document.getElementById('root')
  if (!root) return
  root.style.display = 'none'
  void root.offsetHeight
  root.style.display = ''
}

function repaintSoon(): void {
  // Once right away and once after the keyboard animation settles.
  requestAnimationFrame(forceRepaint)
  setTimeout(forceRepaint, 300)
}

/**
 * Android-app keyboard glue: force repaints around keyboard transitions and
 * keep the focused input visible after the resize.
 */
export function setupNativeKeyboard(): void {
  if (!('Capacitor' in window)) return

  // Lets CSS tone down effects (backdrop blur) that old WebViews mishandle.
  document.documentElement.classList.add('native-app')

  void Keyboard.addListener('keyboardDidShow', () => {
    repaintSoon()
    const el = document.activeElement
    if (el instanceof HTMLElement) {
      setTimeout(
        () => el.scrollIntoView({ block: 'center', behavior: 'smooth' }),
        350,
      )
    }
  })

  void Keyboard.addListener('keyboardDidHide', () => {
    repaintSoon()
  })
}
