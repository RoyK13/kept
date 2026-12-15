import { describe, expect, it } from 'vitest'
import { looksLikeCardBillOrTransfer as looks } from './transfers'

describe('card bill and transfer spotting', () => {
  it('spots card bill payments', () => {
    for (const s of [
      'HDFC CREDIT CARD PAYMENT',
      'CC PAYMENT ICICI',
      'Card Autopay SBI',
      'UPI-CRED CLUB-cred@axis',
      'BILLPAY CARDPMT 4412',
    ]) {
      expect(looks(s), s).toBe(true)
    }
  })
  it('spots transfers between your own accounts', () => {
    for (const s of [
      'NEFT Self Transfer',
      'Transfer to self',
      'IMPS to self 9876',
      'Own account transfer',
    ]) {
      expect(looks(s), s).toBe(true)
    }
  })
  it('leaves ordinary spending alone', () => {
    for (const s of [
      'Swiggy',
      'UPI-RAHUL SHARMA',
      'Credit interest paid',
      'Acme Creditors Pvt Ltd',
      'Zomato order',
      'Cardiology clinic',
    ]) {
      expect(looks(s), s).toBe(false)
    }
  })
})
