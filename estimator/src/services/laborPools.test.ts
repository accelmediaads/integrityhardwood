import { describe, expect, it } from 'vitest'
import type { Area, LineItem } from '../types/estimate'
import { laborPoolSqFtForItem } from './laborPools'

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

function item(partial: Partial<LineItem> & { category: string }): LineItem {
  return {
    id: 'x',
    description: '',
    bidDescription: '',
    hours: 0,
    hoursPer1000SqFt: 10,
    autoHours: true,
    hoursPerStair: 0,
    autoStairHours: false,
    hourlyRate: 100,
    materials: 0,
    materialsPerSqFt: 0,
    autoMaterials: false,
    ...partial,
  }
}

describe('laborPoolSqFtForItem', () => {
  it('sizes renamed refinish categories from refinish area sq ft', () => {
    const areas = [
      area({ id: 'a', jobType: 'Refinish', length: 20, width: 20 }), // 400
    ]
    const pool = laborPoolSqFtForItem(
      item({ category: 'Big Machine Rough Sand' }),
      areas,
      'Refinish',
      400,
    )
    expect(pool).toBe(400)
  })

  it('does not zero refinish sanding hours on a refinish-only job', () => {
    const areas = [
      area({ id: 'a', jobType: '', length: 10, width: 25 }), // 250
    ]
    for (const category of [
      'Big Machine Rough Sand',
      'Vacuum and Trowel',
      'Fine Big Machine',
      'Multi-disk 100',
      'Finish 2nd Coat',
      'Oil 1st Coat',
    ]) {
      expect(
        laborPoolSqFtForItem(item({ category }), areas, 'Refinish', 250),
      ).toBe(250)
    }
  })

  it('keeps flooring install off refinish-only area pools', () => {
    const areas = [
      area({ id: 'a', jobType: 'Refinish', length: 10, width: 10 }),
    ]
    expect(
      laborPoolSqFtForItem(
        item({ category: 'Flooring Install' }),
        areas,
        'Refinish',
        100,
      ),
    ).toBe(0)
  })

  it('sizes install lines from patch area without using patch for refinish', () => {
    const areas = [
      area({ id: 'r', jobType: 'Refinish', length: 20, width: 25 }), // 500
      area({ id: 'p', jobType: 'Patch', length: 4, width: 5 }), // 20
    ]
    expect(
      laborPoolSqFtForItem(
        item({ category: 'Flooring Install' }),
        areas,
        'Refinish',
        500,
      ),
    ).toBe(20)
    expect(
      laborPoolSqFtForItem(
        item({ category: 'Patch Install' }),
        areas,
        'Refinish',
        500,
      ),
    ).toBe(20)
    expect(
      laborPoolSqFtForItem(
        item({ category: 'Big Machine Rough Sand' }),
        areas,
        'Refinish',
        500,
      ),
    ).toBe(500)
    expect(
      laborPoolSqFtForItem(item({ category: 'Vacuum' }), areas, 'Refinish', 500),
    ).toBe(500)
  })

  it('sizes Patch Install from patch sq ft only when an Install room also exists', () => {
    const areas = [
      area({ id: 'k', jobType: 'Install', length: 10, width: 20 }), // 200
      area({ id: 'r', jobType: 'Refinish', length: 10, width: 10 }), // 100
      area({
        id: 'p',
        jobType: 'Patch',
        parentId: 'r',
        length: 4,
        width: 5,
      }), // 20
    ]
    expect(
      laborPoolSqFtForItem(
        item({ category: 'Patch Install' }),
        areas,
        'Refinish',
        100,
      ),
    ).toBe(20)
    expect(
      laborPoolSqFtForItem(
        item({ category: 'Flooring Install' }),
        areas,
        'Refinish',
        100,
      ),
    ).toBe(200)
  })

  it('still sizes install hours on an Install job when rooms are typed Refinish', () => {
    const areas = [
      area({ id: 'a', jobType: 'Refinish', length: 10, width: 10 }), // 100
    ]
    expect(
      laborPoolSqFtForItem(
        item({ category: 'Flooring Install' }),
        areas,
        'Install',
        100,
      ),
    ).toBe(100)
  })

  it('still sizes refinish hours on a Refinish job when rooms are typed Install', () => {
    const areas = [
      area({ id: 'a', jobType: 'Install', length: 10, width: 20 }), // 200
    ]
    expect(
      laborPoolSqFtForItem(
        item({ category: 'Big Machine Rough Sand' }),
        areas,
        'Refinish',
        200,
      ),
    ).toBe(200)
  })
})
