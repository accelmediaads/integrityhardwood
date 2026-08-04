import { describe, expect, it } from 'vitest'
import { classifyWorksheetLaborKind } from '../data/defaultJobTypeProfiles'
import { allocateAreaLaborHours } from './areaLaborAllocation'
import type { Area, LineItem } from '../types/estimate'

function area(partial: Partial<Area> & { id: string }): Area {
  return {
    type: 'room',
    name: 'Room',
    jobType: '',
    complexity: 0,
    length: 10,
    width: 10,
    steps: 0,
    landings: 0,
    ...partial,
  }
}

function item(partial: Partial<LineItem> & { category: string; hours: number }): LineItem {
  return {
    id: partial.category,
    description: '',
    bidDescription: '',
    hoursPer1000SqFt: 0,
    autoHours: false,
    hoursPerStair: 0,
    autoStairHours: false,
    hourlyRate: 100,
    materials: 0,
    materialsPerSqFt: 0,
    autoMaterials: false,
    ...partial,
  }
}

describe('classifyWorksheetLaborKind', () => {
  it('marks overlapping categories as shared', () => {
    expect(classifyWorksheetLaborKind('vacuum')).toBe('shared')
    expect(classifyWorksheetLaborKind('estimate/office')).toBe('shared')
    expect(classifyWorksheetLaborKind('Load Equipment')).toBe('shared')
  })

  it('marks refinish sanding as refinish', () => {
    expect(classifyWorksheetLaborKind('bm rough')).toBe('refinish')
    expect(classifyWorksheetLaborKind('Big Machine Rough Sand')).toBe(
      'refinish',
    )
    expect(classifyWorksheetLaborKind('Vacuum and Trowel')).toBe('refinish')
    expect(classifyWorksheetLaborKind('Fine Big Machine')).toBe('refinish')
    expect(classifyWorksheetLaborKind('Multi-disk 80')).toBe('refinish')
    expect(classifyWorksheetLaborKind('Palm Sand')).toBe('refinish')
    expect(classifyWorksheetLaborKind('Finish 1st Coat')).toBe('refinish')
    expect(classifyWorksheetLaborKind('Oil 1st Coat')).toBe('refinish')
    expect(classifyWorksheetLaborKind('Water Pop')).toBe('refinish')
  })

  it('marks install-only lines as install', () => {
    expect(classifyWorksheetLaborKind('install')).toBe('install')
    expect(classifyWorksheetLaborKind('Flooring Install')).toBe('install')
    expect(classifyWorksheetLaborKind('Carpet Demo')).toBe('install')
  })

  it('marks patch install as patch labor', () => {
    expect(classifyWorksheetLaborKind('Patch Install')).toBe('patch')
    expect(classifyWorksheetLaborKind('fill knot holes')).toBe('patch')
    expect(classifyWorksheetLaborKind('swap')).toBe('patch')
    expect(classifyWorksheetLaborKind('Flooring Install')).toBe('install')
  })

  it('treats unknown custom lines as shared so they still size on refinish jobs', () => {
    expect(classifyWorksheetLaborKind('custom line')).toBe('shared')
  })

  it('marks stair rise as stair', () => {
    expect(classifyWorksheetLaborKind('stair rise')).toBe('stair')
    expect(classifyWorksheetLaborKind('Stair per Rise')).toBe('stair')
  })
})

describe('allocateAreaLaborHours', () => {
  it('splits shared hours by sq ft across install and refinish rooms', () => {
    const areas = [
      area({ id: 'a', jobType: 'Install', length: 10, width: 10 }), // 100
      area({ id: 'b', jobType: 'Refinish', length: 20, width: 10 }), // 200
    ]
    const hours = allocateAreaLaborHours(
      areas,
      [item({ category: 'vacuum', hours: 3 })],
      'Install',
      300,
    )
    expect(hours.get('a')).toBe(1)
    expect(hours.get('b')).toBe(2)
  })

  it('charges shared items once (area sum equals worksheet hours)', () => {
    const areas = [
      area({ id: 'a', jobType: 'Install', length: 10, width: 10 }), // 100
      area({ id: 'b', jobType: 'Refinish', length: 10, width: 10 }), // 100
      area({ id: 'c', jobType: 'Install', length: 10, width: 20 }), // 200
    ]
    const sharedHours = 4
    const hours = allocateAreaLaborHours(
      areas,
      [
        item({ category: 'vacuum', hours: sharedHours }),
        item({ category: 'unload', hours: 2 }),
        item({ category: 'estimate/office', hours: 1.5 }),
      ],
      'Install',
      400,
    )
    const sum = [...hours.values()].reduce((s, h) => s + h, 0)
    // 4 + 2 + 1.5 = 7.5 charged once, not ×3 rooms
    expect(sum).toBe(7.5)
    // 100:100:200 → roughly 1:1:2 (cent rounding may shift 0.01)
    expect(hours.get('a')).toBeCloseTo(1.88, 1)
    expect(hours.get('b')).toBeCloseTo(1.88, 1)
    expect(hours.get('c')).toBeCloseTo(3.75, 1)
  })

  it('disperses shared auto hours across non-patch floor areas by sq ft', () => {
    const areas = [
      area({ id: 'a', jobType: 'Install', length: 10, width: 10 }), // 100
      area({ id: 'b', jobType: 'Refinish', length: 30, width: 10 }), // 300
    ]
    const hours = allocateAreaLaborHours(
      areas,
      [
        item({
          category: 'vacuum',
          hours: 0,
          autoHours: true,
          hoursPer1000SqFt: 10, // 10 × 400/1000 = 4 hrs total
        }),
      ],
      'Install',
      400,
    )
    expect(hours.get('a')).toBe(1) // 100/400 of 4
    expect(hours.get('b')).toBe(3) // 300/400 of 4
    expect((hours.get('a') ?? 0) + (hours.get('b') ?? 0)).toBe(4)
  })

  it('puts install line hours only on install/patch areas', () => {
    const areas = [
      area({ id: 'a', jobType: 'Install', length: 10, width: 10 }), // 100
      area({ id: 'b', jobType: 'Refinish', length: 30, width: 10 }), // 300
    ]
    const hours = allocateAreaLaborHours(
      areas,
      [item({ category: 'install', hours: 4 })],
      'Install',
      400,
    )
    expect(hours.get('a')).toBe(4)
    expect(hours.get('b')).toBe(0)
  })

  it('puts all install hours on the patch when that is the only lumber area', () => {
    const areas = [
      area({ id: 'r', jobType: 'Refinish', length: 20, width: 25 }), // 500
      area({ id: 'p', jobType: 'Patch', length: 4, width: 5 }), // 20
    ]
    const hours = allocateAreaLaborHours(
      areas,
      [
        item({ category: 'Flooring Install', hours: 4 }),
        item({ category: 'Big Machine Rough Sand', hours: 10 }),
      ],
      'Refinish',
      500,
    )
    expect(hours.get('p')).toBe(4)
    expect(hours.get('r')).toBe(10)
  })

  it('puts all install hours on a nested room patch', () => {
    const areas = [
      area({ id: 'living', jobType: 'Refinish', length: 10, width: 10 }), // 100
      area({
        id: 'patch',
        jobType: 'Patch',
        parentId: 'living',
        length: 4,
        width: 5,
      }), // 20
    ]
    const hours = allocateAreaLaborHours(
      areas,
      [
        item({ category: 'Patch Install', hours: 4 }),
        item({ category: 'Big Machine Rough Sand', hours: 10 }),
      ],
      'Refinish',
      100,
    )
    expect(hours.get('patch')).toBe(4)
    expect(hours.get('living')).toBe(10)
  })

  it('adds per-area complexity percent onto that room or patch only', () => {
    const areas = [
      area({ id: 'living', jobType: 'Refinish', length: 10, width: 10 }), // 100
      area({
        id: 'patch',
        jobType: 'Patch',
        parentId: 'living',
        length: 4,
        width: 5,
        complexity: 50,
      }), // 20
    ]
    const hours = allocateAreaLaborHours(
      areas,
      [
        item({ category: 'Patch Install', hours: 4 }),
        item({ category: 'Big Machine Rough Sand', hours: 10 }),
      ],
      'Refinish',
      100,
    )
    // Patch base 4 → +50% = 6; living keeps sanding 10
    expect(hours.get('patch')).toBe(6)
    expect(hours.get('living')).toBe(10)
  })

  it('keeps Patch Install on the patch when another room is Install', () => {
    const areas = [
      area({ id: 'kitchen', jobType: 'Install', length: 10, width: 20 }), // 200
      area({ id: 'living', jobType: 'Refinish', length: 10, width: 10 }), // 100
      area({
        id: 'patch',
        jobType: 'Patch',
        parentId: 'living',
        length: 4,
        width: 5,
      }), // 20
    ]
    const hours = allocateAreaLaborHours(
      areas,
      [
        item({ category: 'Patch Install', hours: 2 }),
        item({ category: 'Flooring Install', hours: 8 }),
        item({ category: 'Big Machine Rough Sand', hours: 5 }),
      ],
      'Refinish',
      100,
    )
    expect(hours.get('patch')).toBe(2)
    // Sand splits across install (200) + refinish (100): kitchen 8+3.33, living 1.67
    expect(hours.get('kitchen')).toBe(11.33)
    expect(hours.get('living')).toBe(1.67)
  })

  it('splits sanding / finish hours across install and refinish rooms', () => {
    const areas = [
      area({ id: 'a', jobType: 'Install', length: 10, width: 10 }), // 100
      area({ id: 'b', jobType: 'Refinish', length: 10, width: 10 }), // 100
    ]
    const hours = allocateAreaLaborHours(
      areas,
      [item({ category: 'bm rough', hours: 5 })],
      'Refinish',
      200,
    )
    expect(hours.get('a')).toBe(2.5)
    expect(hours.get('b')).toBe(2.5)
  })

  it('sizes finish auto hours from install + refinish sq ft', () => {
    const areas = [
      area({ id: 'a', jobType: 'Install', length: 10, width: 10 }), // 100
      area({ id: 'b', jobType: 'Refinish', length: 10, width: 10 }), // 100
    ]
    const hours = allocateAreaLaborHours(
      areas,
      [
        item({
          category: 'bm rough',
          hours: 0,
          autoHours: true,
          hoursPer1000SqFt: 10,
        }),
      ],
      'Install',
      200,
    )
    // 10 hrs/1000 × 200 finish sq ft = 2 hours, split evenly
    expect(hours.get('a')).toBe(1)
    expect(hours.get('b')).toBe(1)
  })

  it('never drops manual hours on mixed jobs (sum equals worksheet total)', () => {
    const areas = [
      area({ id: 'a', jobType: 'Install', length: 10, width: 10 }),
    ]
    // Manual refinish line on an install-only job still lands on the rooms.
    const hours = allocateAreaLaborHours(
      areas,
      [item({ category: 'bm rough', hours: 5 })],
      'Install',
      100,
    )
    expect(hours.get('a')).toBe(5)
  })

  it('sums area hours to worksheet total', () => {
    const areas = [
      area({ id: 'a', jobType: 'Install', length: 10, width: 10 }),
      area({ id: 'b', jobType: 'Refinish', length: 10, width: 10 }),
      area({
        id: 's',
        type: 'staircase',
        jobType: 'Install',
        steps: 12,
        landings: 0,
        length: 0,
        width: 0,
      }),
    ]
    const lines = [
      item({ category: 'vacuum', hours: 3 }),
      item({ category: 'install', hours: 4 }),
      item({ category: 'bm rough', hours: 5 }),
      item({
        category: 'stair rise',
        hours: 0,
        autoStairHours: true,
        hoursPerStair: 0.25,
      }),
    ]
    const hours = allocateAreaLaborHours(areas, lines, 'Install', 200)
    const sum = [...hours.values()].reduce((s, h) => s + h, 0)
    // vacuum 3 + install 4 + bm rough 5 + stair 12*0.25 = 3 → 15
    expect(sum).toBe(15)
    // vacuum 3 shared across install+refinish: 1.5 each
    // bm rough 5 split across finish floors: 2.5 each
    // a: 4 install + 1.5 vacuum + 2.5 sand = 8
    // b: 1.5 vacuum + 2.5 sand = 4
    // s: 3 stair
    expect(hours.get('a')).toBe(8)
    expect(hours.get('b')).toBe(4)
    expect(hours.get('s')).toBe(3)
  })
})
