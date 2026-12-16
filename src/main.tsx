import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { ToastProvider } from '@/components/ui/Toast'
import App from './App'
import { restoreOfflineCache, startOfflineCache } from '@/data/offlineCache'
import './index.css'

const queryClient = new QueryClient({
  // Loaded figures are kept for as long as the page is open, so they can be saved for offline viewing.
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, gcTime: Infinity } },
})

// TanStack Query assumes it is online until told otherwise, which is wrong when opened offline.
onlineManager.setOnline(navigator.onLine)
restoreOfflineCache(queryClient)
startOfflineCache(queryClient)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <App />
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
)

// Makes Kept open with no internet, and installable on a phone so it appears in the Share menu.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js'))
}
