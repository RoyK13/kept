/**
 * Spotting payments that only move money around: a credit card bill paid from a bank account, or a transfer
 * between your own accounts. The card purchases behind a bill are already counted, so counting the bill
 * payment as well would count the same money twice.
 */
const CARD_BILL =
  /\b(credit\s*card|cc\s*(payment|bill|pmt)|card\s*(payment|pmt|bill|autopay)|cardpmt|ccpay|cred\s*club)\b|\bcred\b/i
const SELF_TRANSFER =
  /\b(self|own)\s*(account\s*)?transfer\b|\btransfer\s*to\s*(self|own)\b|\bto\s*self\b|\bown\s*account\b/i

export function looksLikeCardBillOrTransfer(text: string): boolean {
  return CARD_BILL.test(text) || SELF_TRANSFER.test(text)
}
