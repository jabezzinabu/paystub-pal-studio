import { Link } from 'react-router-dom';
import { SUPPORT_EMAIL } from '@/lib/plan';
import './landing.css';

// DRAFT: written from what the code does today. The owner reads and approves it before it is published.
export default function Privacy() {
  return (
    <div className="lp">
      <header className="lp-band lp-nav">
        <Link className="lp-logo" to="/">Paystub Buddy</Link>
        <nav><Link to="/auth">Sign in</Link></nav>
      </header>
      <main className="lp-band lp-text">
        <h1>Privacy</h1>
        <p>Payroll is personal. This is what Paystub Buddy keeps, why, and who else handles it.</p>

        <h2>What we keep</h2>
        <ul>
          <li>Your name and email, so you can sign in</li>
          <li>Your company’s name, address and, if you enter it, its EIN, to print on stubs</li>
          <li>What you enter about employees: names, pay, hours, deductions and, if you add them, email, address and the last four digits of a Social Security number</li>
          <li>The stubs you make</li>
        </ul>

        <h2>How we use it</h2>
        <p>To work out pay and make your stubs. We don’t sell it, and we don’t use it for advertising.</p>

        <h2>Who else handles it</h2>
        <ul>
          <li>Lovable hosts the app, its database and its files, and counts visits to the site</li>
          <li>Google signs you in, if you choose Continue with Google</li>
          <li>If you import old stubs from a PDF, the file is sent through Lovable to a Google AI model that reads it. Spreadsheets are read in your own browser and aren’t sent to AI</li>
        </ul>

        <h2>Who can open it</h2>
        <p>Only someone signed in to your company account can open its employees and stubs.</p>

        <h2>Removing your information</h2>
        <p>
          You can delete employees in the app.
          {SUPPORT_EMAIL && (
            <> To remove stubs or your whole account, email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. Please
            don’t send pay records or Social Security numbers by email.</>
          )}
        </p>
      </main>
    </div>
  );
}
