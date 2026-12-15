import { describe, expect, it } from 'vitest'
import { parseSharedPayment } from './sharedPayment'

describe('parseSharedPayment', () => {
  it('reads a paid message with a date and reference', () => {
    const r = parseSharedPayment('Paid ₹250 to Chai Point on 14 Dec 2026. UPI Ref: 123456789012')
    expect(r).toMatchObject({
      ok: true,
      kind: 'expense',
      amountPaise: 25000,
      payee: 'Chai Point',
      occurredOn: '2026-12-14',
      upiRef: '123456789012',
      uncertain: false,
    })
  })
  it('reads "You paid" with the amount after the name line', () => {
    const r = parseSharedPayment('You paid ₹1,250.50 to Big Bazaar\nTransaction ID 987654321098')
    expect(r).toMatchObject({
      ok: true,
      kind: 'expense',
      amountPaise: 125050,
      payee: 'Big Bazaar',
      upiRef: '987654321098',
    })
  })
  it('reads money received as income', () => {
    const r = parseSharedPayment('Received Rs. 500 from Asha Sharma via UPI')
    expect(r).toMatchObject({ ok: true, kind: 'income', amountPaise: 50000, payee: 'Asha Sharma' })
  })
  it('has no date when the message has none', () => {
    const r = parseSharedPayment('Paid ₹90 to Metro Card')
    expect(r.ok && r.occurredOn).toBeNull()
  })
  it('flags a message that does not say which way the money went', () => {
    const r = parseSharedPayment('₹300 Ravi Kumar')
    expect(r.ok && r.uncertain).toBe(true)
  })
  it('asks for an amount when there is none', () => {
    expect(parseSharedPayment('Payment successful').ok).toBe(false)
    expect(parseSharedPayment('').ok).toBe(false)
  })
})
