import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { AppDataProvider } from '@/data/AppData'
import { ToastProvider } from '@/components/ui/Toast'
import Budgets from '@/pages/Budgets'
import Settings from '@/pages/Settings'

beforeAll(() => {
  window.matchMedia ??= ((q: string) => ({
    matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute('open') }
})

function renderPage(ui: React.ReactElement) {
  sessionStorage.setItem('kept-demo', '1')
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <AppDataProvider>
        <ToastProvider>
          <MemoryRouter>{ui}</MemoryRouter>
        </ToastProvider>
      </AppDataProvider>
    </QueryClientProvider>,
  )
}

test('budgets: setting a limit updates the planned total', async () => {
  renderPage(<Budgets />)
  expect(await screen.findByText(/Planned total ₹33,000/)).toBeInTheDocument()
  const health = screen.getByLabelText('Health budget in rupees')
  await userEvent.type(health, '1500')
  await userEvent.tab()
  expect(await screen.findByText(/Planned total ₹34,500/)).toBeInTheDocument()
})

test('budgets: rejects a nonsense amount', async () => {
  renderPage(<Budgets />)
  const other = await screen.findByLabelText('Other budget in rupees')
  await userEvent.type(other, 'abc')
  await userEvent.tab()
  expect(await screen.findByRole('alert')).toHaveTextContent(/amount in rupees/i)
})

test('budgets: a bill needs a name, an amount and a valid day', async () => {
  renderPage(<Budgets />)
  const add = await screen.findByRole('button', { name: 'Add bill' })
  expect(add).toBeDisabled()
  await userEvent.type(screen.getByLabelText('Bill name'), 'Gym')
  await userEvent.type(screen.getByLabelText('Bill amount'), '1200')
  await userEvent.type(screen.getByLabelText('Due day of month'), '40')
  expect(add).toBeDisabled()
  await userEvent.clear(screen.getByLabelText('Due day of month'))
  await userEvent.type(screen.getByLabelText('Due day of month'), '5')
  expect(add).toBeEnabled()
  await userEvent.click(add)
  expect(await screen.findByText('Gym')).toBeInTheDocument()
  expect(screen.getByText(/Due on the 5th/)).toBeInTheDocument()
})

test('settings: validates the cushion target and saves', async () => {
  renderPage(<Settings />)
  const cushion = await screen.findByLabelText(/Cushion target/)
  await userEvent.clear(cushion)
  await userEvent.type(cushion, '99')
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/between 1 and 24/)
  await userEvent.clear(cushion)
  await userEvent.type(cushion, '6')
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(await screen.findByText('Saved')).toBeInTheDocument()
})

test('settings: deleting needs confirmation (demo clears without typing)', async () => {
  renderPage(<Settings />)
  await userEvent.click(await screen.findByRole('button', { name: 'Clear demo data' }))
  const dialog = await screen.findByRole('dialog', { hidden: true })
  expect(within(dialog).getByRole('button', { name: 'Clear' })).toBeEnabled()
  await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
})
