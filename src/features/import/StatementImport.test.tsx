import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AppDataProvider } from '@/data/AppData'
import { StatementImport } from './StatementImport'

async function importCsv(rows: string[]) {
  sessionStorage.setItem('kept-demo', '1')
  const { container } = render(
    <QueryClientProvider client={new QueryClient()}>
      <AppDataProvider>
        <StatementImport />
      </AppDataProvider>
    </QueryClientProvider>,
  )
  const file = new File([['Date,Description,Debit,Credit', ...rows].join('\n')], 'bank.csv', {
    type: 'text/csv',
  })
  await userEvent.upload(container.querySelector<HTMLInputElement>('#statement-file')!, file)
  return (await screen.findByText(/found in bank\.csv/)).textContent
}

test('one row is described in the singular', async () => {
  const summary = await importCsv(['07/12/2026,Credit card bill payment,6200,'])
  expect(summary).toContain('1 row found in bank.csv.')
  expect(summary).toContain('1 looks like a card bill')
  expect(summary).toContain('is turned off')
})

test('several rows are described in the plural', async () => {
  const summary = await importCsv([
    '07/12/2026,Credit card bill payment,6200,',
    '08/12/2026,Own account transfer,5000,',
  ])
  expect(summary).toContain('2 rows found in bank.csv.')
  expect(summary).toContain('2 look like a card bill')
  expect(summary).toContain('are turned off')
})
