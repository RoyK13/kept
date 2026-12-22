import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Wordmark } from '@/components/brand/Wordmark'

function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 px-5 py-8">
      <Link to="/" aria-label="Back to Kept">
        <Wordmark className="text-[22px]" />
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">{title}</h1>
      <div className="flex flex-col gap-3 text-sm leading-relaxed">{children}</div>
      <p className="flex gap-4 text-sm">
        <Link to="/privacy" className="underline underline-offset-2">
          Privacy
        </Link>
        <Link to="/terms" className="underline underline-offset-2">
          Terms
        </Link>
        <Link to="/" className="underline underline-offset-2">
          Back to Kept
        </Link>
      </p>
      <p className="rounded-ctl bg-track p-3 text-sm text-ink-2">
        This page describes how the app works today. It is not legal advice.
      </p>
    </div>
  )
}

const H2 = ({ children }: { children: ReactNode }) => (
  <h2 className="mt-2 text-base font-semibold">{children}</h2>
)

export function Privacy() {
  return (
    <Page title="Privacy">
      <p>
        Kept is a personal finance dashboard. This page says what it collects and what it does with
        it.
      </p>
      <H2>What is collected</H2>
      <ul className="list-disc pl-5">
        <li>
          Your email address. If you sign up with an email and password, the password is stored by
          the authentication service as a hash. If you continue with Google, Google gives Kept your
          email address and name. Kept does not receive your Google password.
        </li>
        <li>
          Everything you type: transactions, categories, budgets, bills, savings goals (name,
          target, amount saved and date), monthly totals and your settings.
        </li>
        <li>
          The mutual funds you add to your watchlist, and the number of units you hold if you choose
          to enter it (the AMFI scheme codes and unit counts only, no folio or account numbers).
        </li>
        <li>Your theme choice, kept in your browser only.</li>
      </ul>
      <H2>What is not collected</H2>
      <ul className="list-disc pl-5">
        <li>No bank login, card number, UPI PIN or account number. Kept does not link to banks.</li>
        <li>
          No advertising or tracking scripts, and no selling of your data. It is shared only with the
          services named on this page, to run Kept.
        </li>
      </ul>
      <H2>Where it lives</H2>
      <p>
        Account data is stored in a Supabase project, with row-level security so each account can
        only read and change its own rows. Sign-in with Google is handled by Google and Supabase.
        Account data hosting: Supabase, in the eu-west-2 region (London).
      </p>
      <H2>The help chat</H2>
      <p>
        When you type a question in Help and are signed in, the words you type are sent to
        Cloudflare&apos;s Workers AI, only to work out which answer to show. Anything you type in the
        question goes too, so leave out amounts and names you would rather not send. Your entries and
        figures are not sent: answers that use them are worked out on your device. Kept does not save
        your questions, and the chat is gone when you close the app. Cloudflare says it does not use
        this content to train AI models. Your sign-in is checked before a question is accepted.
        Questions you pick from the list are not sent anywhere.
      </p>
      <p>Cloudflare also hosts the Kept website.</p>
      <H2>The copy on your device</H2>
      <p>
        So that Kept opens with no internet, your browser keeps the app&apos;s files and a copy of
        the figures you last loaded, including transactions, budgets, bills, goals and your fund
        watchlist. The copy is not encrypted by Kept, so anyone who can use your unlocked device and
        browser can read it. It is erased when you sign out. If you delete your account, a copy on
        another device stays until Kept is next opened there with internet and its sign-in is
        checked again. Expenses and income you add with no internet are also held on the device
        until they are sent. Signing out deletes any that have not been sent, after warning you. On a
        shared computer, sign out when you finish.
      </p>
      <H2>Your choices</H2>
      <p>
        You can export your entries as JSON or CSV, or delete your account and all of its data,
        including your fund watchlist, from Settings. The watchlist is not part of the export.
      </p>
      <H2>Withdrawing consent and complaints</H2>
      <p>
        You can withdraw your consent at any time by deleting your account in Settings, which
        removes your data from Kept. To raise a complaint about how your data is handled, or to ask
        what is held about you, write to the contact email below. Complaints are answered within 7
        days. The operator named below handles complaints.
      </p>
      <H2>Contact and retention</H2>
      <p>
        Operator: Kaustav Roy, Gurgaon, Haryana, India. Contact email: 13kaustav@gmail.com. This
        page is governed by the laws of India, with courts in Gurgaon. Backups: none are kept, so
        your data is removed when you delete your account.
      </p>
    </Page>
  )
}

export function Terms() {
  return (
    <Page title="Terms">
      <p>By using Kept you agree to these terms.</p>
      <ul className="list-disc pl-5">
        <li>
          Kept is a tool for tracking what you enter. It does not give financial, tax or investment
          advice.
        </li>
        <li>
          FD rates shown in Kept are copied from each bank&apos;s own public page about once a week.
          They may be out of date, may be the highest rate across tenures, and may not apply to you.
          They are information, not a recommendation to open any deposit. Check the bank before you
          invest.
        </li>
        <li>
          Mutual fund NAVs shown in Kept are copied from AMFI&apos;s public daily file. They may be
          late or wrong, and a NAV is a price, not a return or a recommendation to buy or sell.
        </li>
        <li>
          Help can suggest how much of your income to save and how much to spend. This is simple
          arithmetic on what you entered and a common rule of thumb, not financial advice. Typed
          questions are matched by an AI, which can misread them.
        </li>
        <li>
          The safe-to-spend figure is arithmetic on the numbers you provide. If those are wrong or
          out of date, so is the result.
        </li>
        <li>
          Kept is free. It is provided as is, without a promise that it is always available or free
          of errors.
        </li>
        <li>
          You are responsible for keeping your sign-in safe and for the accuracy of what you enter.
        </li>
        <li>You can stop using Kept and delete your account at any time from Settings.</li>
      </ul>
      <p>
        Operator: Kaustav Roy, Gurgaon, Haryana, India. Contact: 13kaustav@gmail.com. These terms
        are governed by the laws of India, with courts in Gurgaon.
      </p>
    </Page>
  )
}
