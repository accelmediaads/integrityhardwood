import { describe, expect, it } from 'vitest'
import { buildRusticLumber } from '../data/defaultMaterials'
import {
  lumberMaterialId,
  normalizeLumberMaterial,
  parseLegacyLumberId,
  parseLegacyLumberName,
} from './lumber'

describe('parseLegacyLumberName', () => {
  it('splits grade, species, and width from a legacy label', () => {
    expect(
      parseLegacyLumberName('Select Red Oak 3.25" (Unfinished Solid)'),
    ).toEqual({ species: 'Red Oak', grade: 'Select', widthIn: 3.25 })
    expect(
      parseLegacyLumberName('#1 Common White Oak 5" (Unfinished Solid)'),
    ).toEqual({ species: 'White Oak', grade: '#1 Common', widthIn: 5 })
  })
})

describe('parseLegacyLumberId', () => {
  it('reads grade and width from catalog ids', () => {
    expect(
      parseLegacyLumberId(lumberMaterialId('Red Oak', 'Select', 3.25)),
    ).toEqual({ species: 'Red Oak', grade: 'Select', widthIn: 3.25 })
    expect(
      parseLegacyLumberId(lumberMaterialId('Red Oak', '#1 Common', 5)),
    ).toEqual({ species: 'Red Oak', grade: '#1 Common', widthIn: 5 })
    expect(parseLegacyLumberId(lumberMaterialId('Ash', '', 2.25))).toEqual({
      species: 'Ash',
      grade: '',
      widthIn: 2.25,
    })
  })

  it('reads legacy single-width ids without width in the slug', () => {
    expect(parseLegacyLumberId('mat_rustic_select_red_oak__unfinished_solid')).toEqual({
      species: 'Red Oak',
      grade: 'Select',
      widthIn: 0,
    })
  })
})

describe('normalizeLumberMaterial', () => {
  it('backfills grade from id when name is species-only', () => {
    const seed = buildRusticLumber().find(
      (m) => m.species === 'Red Oak' && m.grade === 'Select' && m.widthIn === 3.25,
    )!
    const legacy = {
      ...seed,
      name: 'Red Oak',
      species: 'Red Oak',
      grade: '',
    }
    expect(normalizeLumberMaterial(legacy).grade).toBe('Select')
  })

  it('backfills grade from legacy name when structured fields are empty', () => {
    const seed = buildRusticLumber()[0]
    const legacy = {
      ...seed,
      name: 'Select American Cherry 4" (Unfinished Solid)',
      species: '',
      grade: '',
      widthIn: 0,
    }
    const normalized = normalizeLumberMaterial(legacy)
    expect(normalized.species).toBe('American Cherry')
    expect(normalized.grade).toBe('Select')
    expect(normalized.widthIn).toBe(4)
    expect(normalized.name).toBe('American Cherry')
  })
})
