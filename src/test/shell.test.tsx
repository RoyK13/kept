import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import { AppShell } from '@/components/layout/AppShell'
import { AppDataProvider } from '@/data/AppData'

beforeAll(() => {
  window.matchMedia ??= ((q: string) => ({
    matches: false,
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
})

function renderShell() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AppDataProvider>
        <MemoryRouter>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<p>home</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AppDataProvider>
    </QueryClientProvider>,
  )
}

test('theme switch updates the document theme and persists the choice', async () => {
  renderShell()
  await userEvent.click(screen.getByRole('radio', { name: 'Dark' }))
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(localStorage.getItem('kept-theme')).toBe('dark')
  await userEvent.click(screen.getByRole('radio', { name: 'Light' }))
  expect(document.documentElement.dataset.theme).toBe('light')
})

test('navigation exposes the main sections', () => {
  renderShell()
  expect(screen.getAllByRole('link', { name: /overview/i }).length).toBeGreaterThan(0)
  expect(screen.getAllByRole('link', { name: /budgets/i }).length).toBeGreaterThan(0)
})
