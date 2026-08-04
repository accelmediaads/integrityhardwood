import { describe, expect, it } from 'vitest'
import {
  arrayMove,
  reorderById,
  withContiguousSortOrder,
} from '../ui/sortable'

describe('sortable helpers', () => {
  it('reorders by id', () => {
    const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    expect(reorderById(items, 'a', 'c')?.map((i) => i.id)).toEqual([
      'b',
      'c',
      'a',
    ])
    expect(reorderById(items, 'a', 'a')).toBeNull()
  })

  it('arrayMove matches expected indices', () => {
    expect(arrayMove(['x', 'y', 'z'], 0, 2)).toEqual(['y', 'z', 'x'])
  })

  it('assigns contiguous sortOrder', () => {
    const next = withContiguousSortOrder([
      { id: 'a', sortOrder: 5 },
      { id: 'b', sortOrder: 1 },
    ])
    expect(next.map((i) => i.sortOrder)).toEqual([0, 1])
  })
})
