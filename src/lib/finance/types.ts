import type { ISODate } from './dates'
import type { Paise } from './money'

export type Kind = 'expense' | 'income'
export type TxnStatus = 'completed' | 'pending' | 'failed' | 'reversed' | 'excluded'

export type Txn = {
  id: string
  kind: Kind
  amountPaise: Paise
  categoryId: string | null
  occurredOn: ISODate
  payee?: string | null
  status?: TxnStatus
}

export type Bill = {
  id: string
  name: string
  amountPaise: Paise
  dueDay: number
  /** 1 (or missing) = every month, 3, 6 or 12. */
  everyMonths?: number
  /** A month (1 to 12) in which a bill paid less often than monthly falls. */
  dueMonth?: number | null
  active: boolean
}
