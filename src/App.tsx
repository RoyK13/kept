import { BrowserRouter, Route, Routes } from 'react-router'
import { AppDataProvider } from '@/data/AppData'
import { Gate } from '@/components/layout/Gate'
import { AppShell } from '@/components/layout/AppShell'
import Overview from '@/pages/Overview'
import Transactions from '@/pages/Transactions'
import Budgets from '@/pages/Budgets'
import Settings from '@/pages/Settings'
import AddExpense from '@/pages/AddExpense'
import Share from '@/pages/Share'
import FdRates from '@/pages/FdRates'
import Funds from '@/pages/Funds'
import { Privacy, Terms } from '@/pages/Legal'

export default function App() {
  return (
    <AppDataProvider>
      <BrowserRouter>
        <Routes>
          <Route path="privacy" element={<Privacy />} />
          <Route path="terms" element={<Terms />} />
          <Route element={<Gate />}>
            <Route element={<AppShell />}>
              <Route index element={<Overview />} />
              <Route path="transactions" element={<Transactions />} />
              <Route path="budgets" element={<Budgets />} />
              <Route path="settings" element={<Settings />} />
              <Route path="add" element={<AddExpense />} />
              <Route path="share" element={<Share />} />
              <Route path="rates" element={<FdRates />} />
              <Route path="funds" element={<Funds />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </AppDataProvider>
  )
}
