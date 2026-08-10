import type { CloudSnapshot } from './sync/types'

export type { CloudSnapshot as LocalSnapshot }
export { captureSnapshot, applySnapshot } from './sync/api'
