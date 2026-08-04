/**
 * Keep up to 10 US digits. Strips a leading country-code 1 when 11 digits.
 */
export function phoneDigits(value: string): string {
  let digits = value.replace(/\D/g, '')
  if (digits.length === 11 && digits.startsWith('1')) {
    digits = digits.slice(1)
  }
  return digits.slice(0, 10)
}

/**
 * Auto-format a US phone as the user types: (208) 596-6758
 */
export function formatPhoneNumber(value: string): string {
  const digits = phoneDigits(value)
  const len = digits.length
  if (len === 0) return ''
  if (len < 4) return digits
  if (len < 7) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
}
