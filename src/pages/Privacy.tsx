import { Link } from 'react-router-dom';
import { PublicFooter } from '@/components/PublicFooter';
import { SUPPORT_EMAIL } from '@/lib/plan';


// DRAFT: written from what the code does today. The owner reads and approves it before it is published.
export default function Privacy() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-canary px-4 md:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 py-3">
          <Link className="text-lg font-extrabold tracking-tight" to="/">Paystub Buddy</Link>
          <Link className="flex h-11 items-center font-semibold hover:underline" to="/auth">Sign in</Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-4 px-4 py-12 text-lg md:px-8 md:py-20 [&_a]:font-semibold [&_a]:text-pen [&_h2]:pt-5 [&_h2]:text-2xl [&_h2]:font-extrabold [&_h2]:tracking-tight [&_p]:max-w-prose [&_ul]:max-w-prose [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
        <h1>Privacy</h1>
        <p>Payroll is personal. This is what Paystub Buddy keeps, why, and who else handles it.</p>

        <h2>What we keep</h2>
        <ul>
          <li>Your name and email, so you can sign in</li>
          <li>Your company’s name, address and, if you enter it, its EIN, to print on stubs</li>
          <li>What you enter about employees: names, pay, hours, deductions and, if you add them, email, address and the last four digits of a Social Security number</li>
          <li>The contractors you pay, if you enter them: names, amounts, how you paid, the job, and whether you have their W-9. We don’t keep the W-9 itself</li>
          <li>The stubs you make</li>
        </ul>

        <h2>How we use it</h2>
        <p>To work out pay and make your stubs. We don’t sell it, and we don’t use it for advertising.</p>

        <h2>Who else handles it</h2>
        <ul>
          <li>Lovable hosts the app, its database and its files, and counts visits to the site</li>
          <li>Google signs you in, if you choose Continue with Google</li>
          <li>Stripe takes the payment, if you start a monthly plan. It gets your email and card details. We never see your card number</li>
          <li>If you import old stubs from a PDF, the file is sent through Lovable to a Google AI model that reads it. Spreadsheets are read in your own browser and aren’t sent to AI</li>
          <li>If you say a payday out loud, your browser turns your speech into text. Some browsers send the sound to their maker to do that, such as Google for Chrome or Apple for Safari. We never get the recording. The words are sorted into a payday in your own browser and aren’t sent to AI</li>
        </ul>

        <h2>Who can open it</h2>
        <p>Only someone signed in to your company account can open its employees, contractors and stubs.</p>

        <h2>Removing your information</h2>
        <p>
          You can delete employees in the app, and their stubs go with them. Deleting a contractor deletes their payments too.
          {SUPPORT_EMAIL && (
            <> To remove stubs or your whole account, email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. Please
            don’t send pay records or Social Security numbers by email.</>
          )}
        </p>
      </main>
      <PublicFooter />
    </div>
  );
}
