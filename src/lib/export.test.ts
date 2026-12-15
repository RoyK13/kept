import { csvCell, transactionsToCsv } from './export'
import { createDemoStore } from '@/data/demoStore'

describe('csvCell', () => {
  it('neutralises spreadsheet formulas', () => {
    expect(csvCell('=SUM(A1:A9)')).toBe("'=SUM(A1:A9)")
    expect(csvCell('+91 98765')).toBe("'+91 98765")
    expect(csvCell('-cmd|calc')).toBe("'-cmd|calc")
    expect(csvCell('@SUM(1)')).toBe("'@SUM(1)")
    expect(csvCell('\tcmd')).toBe("'\tcmd")
  })
  it('quotes commas, quotes and newlines, and leaves plain text alone', () => {
    expect(csvCell('a,b')).toBe('"a,b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('two\nlines')).toBe('"two\nlines"')
    expect(csvCell('Swiggy')).toBe('Swiggy')
    expect(csvCell(null)).toBe('')
    expect(csvCell(12.5)).toBe('12.5')
  })
})

describe('transactionsToCsv', () => {
  it('writes a header, one line per transaction, and guards hostile payees', async () => {
    const store = createDemoStore('2026-12-15')
    await store.addTransaction({ kind: 'expense', amountPaise: 12345, occurredOn: '2026-12-15', payee: '=HYPERLINK("http://x")' })
    const csv = transactionsToCsv(await store.exportAll())
    const lines = csv.trim().split('\r\n')
    expect(lines[0]).toBe('date,type,amount_rupees,category,payee,note,status,source,upi_ref')
    expect(lines.length).toBeGreaterThan(10)
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`)
    expect(csv).toContain('123.45')
  })
})
