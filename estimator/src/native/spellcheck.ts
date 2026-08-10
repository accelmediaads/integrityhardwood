/**
 * Browsers often leave spellcheck off for <input type="text">.
 * Enable it for text-like fields that don't set the attribute themselves.
 * Passwords, emails, URLs, phones, and numbers stay unchecked.
 */
export function setupSpellcheck(): void {
  document.documentElement.spellcheck = true

  document.addEventListener(
    'focusin',
    (event) => {
      const el = event.target
      if (el instanceof HTMLTextAreaElement) {
        if (!el.hasAttribute('spellcheck')) el.spellcheck = true
        return
      }
      if (!(el instanceof HTMLInputElement)) return
      if (el.hasAttribute('spellcheck')) return
      const type = el.type
      if (type === 'text' || type === 'search') {
        el.spellcheck = true
      }
    },
    true,
  )
}
