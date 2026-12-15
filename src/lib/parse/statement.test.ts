import { describe, expect, it } from 'vitest'
import {
  cleanPayee,
  findDate,
  isDuplicate,
  parseAmount,
  parseCsv,
  parseStatementCsv,
  parseStatementText,
} from './statement'

describe('findDate', () => {
  it('reads day-first numeric dates', () => {
    expect(findDate('05/12/2026')?.date).toBe('2026-12-05')
    expect(findDate('05-12-26')?.date).toBe('2026-12-05')
  })
  it('reads month names and ISO dates', () => {
    expect(findDate('5 Dec 2026')?.date).toBe('2026-12-05')
    expect(findDate('Dec 5, 2026')?.date).toBe('2026-12-05')
    expect(findDate('2026-12-05')?.date).toBe('2026-12-05')
  })
  it('rejects impossible dates', () => {
    expect(findDate('31/02/2026')).toBeNull()
  })
})

describe('parseAmount', () => {
  it('handles commas, symbols and brackets', () => {
    expect(parseAmount('1,23,456.50')).toBe(123456.5)
    expect(parseAmount('₹ 120')).toBe(120)
    expect(parseAmount('(45.00)')).toBe(-45)
    expect(parseAmount('')).toBeNull()
  })
})

describe('parseCsv', () => {
  it('handles quotes and semicolons', () => {
    expect(parseCsv('a;b;c\n"x;y";2;3')).toEqual([
      ['a', 'b', 'c'],
      ['x;y', '2', '3'],
    ])
  })
})

describe('cleanPayee', () => {
  it('pulls the merchant out of a UPI narration', () => {
    expect(cleanPayee('UPI/P2M/123456789012/SWIGGY LIMITED/Payment')).toBe('Swiggy Limited')
    expect(cleanPayee('UPI-RAVI KUMAR-ravi@okaxis-HDFC-123456789012-NA')).toBe('Ravi Kumar')
    expect(cleanPayee('Paid to Big Bazaar')).toBe('Big Bazaar')
    expect(cleanPayee('NEFT CR-ACME LTD-FREELANCE')).toBe('Acme Ltd')
  })
})

describe('parseStatementCsv', () => {
  it('reads separate debit and credit columns after a preamble', () => {
    const csv = [
      'Account Statement,,,,',
      'Date,Narration,Chq/Ref No,Withdrawal Amt,Deposit Amt,Closing Balance',
      '01/12/2026,UPI/P2M/111111111111/ZOMATO/Food,111111111111,"1,250.00",,"8,750.00"',
      '02/12/2026,NEFT CR-ACME LTD-SALARY,0000,,"50,000.00","58,750.00"',
      'Total,,,,,',
    ].join('\n')
    const r = parseStatementCsv(csv)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.entries).toHaveLength(2)
    expect(r.entries[0]).toMatchObject({
      kind: 'expense',
      amountPaise: 125000,
      occurredOn: '2026-12-01',
      payee: 'Zomato',
      upiRef: '111111111111',
    })
    expect(r.entries[1]).toMatchObject({ kind: 'income', amountPaise: 5000000 })
  })

  it('reads one signed amount column and skips failed rows', () => {
    const csv = [
      'Date,Description,Amount,Status',
      '03/12/2026,Paid to Uber,-240,Success',
      '04/12/2026,Paid to Ola,-90,Failed',
    ].join('\n')
    const r = parseStatementCsv(csv)
    expect(r.ok && r.entries).toHaveLength(1)
    expect(r.ok && r.skipped).toBe(1)
  })

  it('uses a Dr/Cr column', () => {
    const csv = ['Txn Date,Details,Amount,Dr/Cr', '05/12/2026,Refund Amazon,300.00,CR'].join('\n')
    const r = parseStatementCsv(csv)
    expect(r.ok && r.entries[0].kind).toBe('income')
  })

  it('explains when the columns are missing', () => {
    const r = parseStatementCsv('foo,bar\n1,2')
    expect(r.ok).toBe(false)
  })
})

describe('parseStatementText', () => {
  it('uses the balance to tell money out from money in', () => {
    const text = [
      '01/12/2026 UPI/P2M/111111111111/SWIGGY 450.00 9,550.00',
      '02/12/2026 SALARY ACME 10,000.00 19,550.00',
      '03/12/2026 UPI/P2A/222222222222/RAVI 550.00 19,000.00',
    ].join('\n')
    const r = parseStatementText(text)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.entries.map((e) => e.kind)).toEqual(['expense', 'income', 'expense'])
    expect(r.entries[1].uncertain).toBe(false)
  })

  it('reads UPI app style lines with words for direction', () => {
    const r = parseStatementText(
      'Dec 5, 2026 Paid to Chai Point DEBIT ₹120\nDec 6, 2026 Received from Asha CREDIT ₹500',
    )
    expect(r.ok && r.entries.map((e) => [e.kind, e.amountPaise])).toEqual([
      ['expense', 12000],
      ['income', 50000],
    ])
  })

  it('flags rows it cannot classify', () => {
    const r = parseStatementText('05/12/2026 Something odd 100.00')
    expect(r.ok && r.entries[0].uncertain).toBe(true)
  })
})

describe('isDuplicate', () => {
  const e = { kind: 'expense' as const, amountPaise: 100, occurredOn: '2026-12-01', upiRef: null }
  it('matches on date, amount and kind', () => {
    expect(
      isDuplicate(e, [
        { kind: 'expense', amountPaise: 100, occurredOn: '2026-12-01', upiRef: null },
      ]),
    ).toBe(true)
    expect(
      isDuplicate(e, [
        { kind: 'expense', amountPaise: 101, occurredOn: '2026-12-01', upiRef: null },
      ]),
    ).toBe(false)
  })
  it('prefers the UPI reference when both have one', () => {
    expect(
      isDuplicate({ ...e, upiRef: 'a' }, [
        { kind: 'expense', amountPaise: 100, occurredOn: '2026-12-01', upiRef: 'b' },
      ]),
    ).toBe(false)
  })
})
