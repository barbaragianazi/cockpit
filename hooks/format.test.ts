import { expect, test } from 'claude-code/testing'

import { colorFor, formatDuration, formatTokens, solid } from './format'

test('formatDuration', () => {
  expect(formatDuration(0)).toBe('0m')
  expect(formatDuration(9 * 60000)).toBe('9m')
  expect(formatDuration(198 * 60000)).toBe('3h18')
  expect(formatDuration(185 * 60000)).toBe('3h05')
  expect(formatDuration((5 * 1440 + 15 * 60) * 60000)).toBe('5d15h')
  expect(formatDuration(240 * 60000)).toBe('4h')
  expect(formatDuration(4 * 1440 * 60000)).toBe('4d')
  expect(formatDuration((4 * 1440 + 30) * 60000)).toBe('4d')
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

test('formatTokens', () => {
  expect(formatTokens(850)).toBe('850')
  expect(formatTokens(312_200)).toBe('312 mil')
  expect(formatTokens(999_900)).toBe('1 milhão')
  expect(formatTokens(1_250_000)).toBe('1,3 milhão')
  expect(formatTokens(2_000_000)).toBe('2 milhões')
})
