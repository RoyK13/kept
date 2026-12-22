import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { AppDataProvider } from '@/data/AppData'
import { HelpChat } from './HelpChat'

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open')
  }
})

async function openHelp() {
  sessionStorage.setItem('kept-demo', '1')
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AppDataProvider>
        <MemoryRouter>
          <HelpChat />
        </MemoryRouter>
      </AppDataProvider>
    </QueryClientProvider>,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Ask AI' }))
  return screen.getByRole('dialog')
}

test('a listed question is answered without asking the AI', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch')
  const dialog = await openHelp()
  await userEvent.click(
    within(dialog).getByRole('button', { name: 'How much should I save and spend?' }),
  )
  expect(await within(dialog).findByText('Suggested savings')).toBeInTheDocument()
  await userEvent.click(within(dialog).getByRole('radio', { name: '30%' }))
  expect(within(dialog).getByText('Saving 30% of what you have received so far:')).toBeVisible()
  expect(fetchSpy).not.toHaveBeenCalled()
  fetchSpy.mockRestore()
})

test('a typed question without a sign-in says why, and the chat keeps its history', async () => {
  const dialog = await openHelp()
  await userEvent.type(within(dialog).getByLabelText('Your question'), 'how much to save')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Ask' }))
  expect(await within(dialog).findByText(/need you to be signed in/)).toBeInTheDocument()
  await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
  await userEvent.click(screen.getByRole('button', { name: 'Ask AI' }))
  expect(screen.getByText('how much to save')).toBeInTheDocument()
})
