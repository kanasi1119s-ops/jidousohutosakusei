import { expect, it } from 'vitest'
import { formatPayable } from './numparse'

it('還付はマイナス表示ではなく還付見込として表示する', () => {
  expect(formatPayable(-123456)).toBe('還付見込 123,456円')
  expect(formatPayable(5000)).toBe('5,000円')
  expect(formatPayable(0)).toBe('0円')
})
