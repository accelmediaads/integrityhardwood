import { describe, expect, it } from 'vitest'
import {
  continueBulletOnEnter,
  parseFormattedText,
  toggleBulletLines,
} from './formattedText'

describe('parseFormattedText', () => {
  it('keeps plain paragraphs', () => {
    expect(parseFormattedText('One sentence.\n\nTwo.')).toEqual([
      { type: 'paragraph', text: 'One sentence.' },
      { type: 'paragraph', text: 'Two.' },
    ])
  })

  it('parses bullet markers', () => {
    expect(
      parseFormattedText('Intro\n- first\n* second\n• third'),
    ).toEqual([
      { type: 'paragraph', text: 'Intro' },
      { type: 'bullet', text: 'first' },
      { type: 'bullet', text: 'second' },
      { type: 'bullet', text: 'third' },
    ])
  })
})

describe('toggleBulletLines', () => {
  it('adds and removes bullet prefixes', () => {
    const added = toggleBulletLines('alpha\nbeta', 0, 11)
    expect(added.value).toBe('- alpha\n- beta')
    const removed = toggleBulletLines(added.value, 0, added.value.length)
    expect(removed.value).toBe('alpha\nbeta')
  })
})

describe('continueBulletOnEnter', () => {
  it('continues a bullet list', () => {
    const value = '- item'
    const next = continueBulletOnEnter(value, value.length, value.length)
    expect(next?.value).toBe('- item\n- ')
  })

  it('exits an empty bullet line', () => {
    const value = '- item\n- '
    const caret = value.length
    const next = continueBulletOnEnter(value, caret, caret)
    expect(next?.value).toBe('- item\n')
  })
})
