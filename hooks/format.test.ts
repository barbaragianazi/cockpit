import { expect, test } from 'claude-code/testing'

import { colorFor, formatDuration, solid } from './format'

test('formatDuration', () => {
  expect(formatDuration(0)).toBe('0m')
  expect(formatDuration(9 * 60000)).toBe('9m')
  expect(formatDuration(198 * 60000)).toBe('3h18')
  expect(formatDuration(185 * 60000)).toBe('3h05')
  expect(formatDuration((5 * 1440 + 15 * 60) * 60000)).toBe('5d15h')
  expect(formatDuration(-5000)).toBe('0m')
})

test('colorFor', () => {
  expect(colorFor(13)).toBe('#3b82f6')
  expect(colorFor(70)).toBe('#f59e0b')
  expect(colorFor(89.9)).toBe('#f59e0b')
  expect(colorFor(90)).toBe('#ef4444')
})

test('solid', () => {
  expect(solid('2h 35min')).toBe('2h\u00A035min')
})
