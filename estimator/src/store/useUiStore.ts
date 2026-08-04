import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** Identifier for a table whose columns can be shown/hidden. */
export type TableId = 'categories' | 'materials' | 'lumber'

export type ColorMode = 'dark' | 'light'

const THEME_COLORS = {
  dark: '#1a1612',
  light: '#f5f0e8',
} as const

/** Apply color mode to the document (class + theme-color meta). */
export function applyColorMode(mode: ColorMode): void {
  const root = document.documentElement
  root.classList.toggle('light', mode === 'light')
  root.classList.toggle('dark', mode === 'dark')
  root.style.colorScheme = mode
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', THEME_COLORS[mode])
}

interface UiState {
  colorMode: ColorMode
  setColorMode: (mode: ColorMode) => void
  /** Columns explicitly hidden per table (missing key = visible). */
  hiddenColumns: Record<TableId, Record<string, boolean>>
  toggleColumn: (table: TableId, key: string) => void
  isColumnVisible: (table: TableId, key: string) => boolean
  /** User-set column widths in px, per table then column key. */
  columnWidths: Record<string, Record<string, number>>
  setColumnWidth: (table: TableId, key: string, width: number) => void
  resetColumnWidths: (table: TableId) => void
  /** Collapsed card sections keyed by stable card id. */
  collapsedCards: Record<string, boolean>
  setCardCollapsed: (id: string, collapsed: boolean) => void
}

export const useUiStore = create<UiState>()(
  persist(
    (set, get) => ({
      colorMode: 'dark',
      setColorMode: (mode) => {
        applyColorMode(mode)
        set({ colorMode: mode })
      },
      hiddenColumns: { categories: {}, materials: {}, lumber: {} },
      toggleColumn: (table, key) =>
        set((state) => {
          const current = state.hiddenColumns[table] ?? {}
          return {
            hiddenColumns: {
              ...state.hiddenColumns,
              [table]: { ...current, [key]: !current[key] },
            },
          }
        }),
      isColumnVisible: (table, key) => !get().hiddenColumns[table]?.[key],
      columnWidths: {},
      setColumnWidth: (table, key, width) =>
        set((state) => ({
          columnWidths: {
            ...state.columnWidths,
            [table]: { ...(state.columnWidths[table] ?? {}), [key]: width },
          },
        })),
      resetColumnWidths: (table) =>
        set((state) => {
          const next = { ...state.columnWidths }
          delete next[table]
          return { columnWidths: next }
        }),
      collapsedCards: {},
      setCardCollapsed: (id, collapsed) =>
        set((state) => ({
          collapsedCards: { ...state.collapsedCards, [id]: collapsed },
        })),
    }),
    {
      name: 'hw-estimator-ui',
      onRehydrateStorage: () => (state) => {
        if (state?.colorMode) applyColorMode(state.colorMode)
      },
    },
  ),
)
