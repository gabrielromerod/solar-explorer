import Screen from './ui/Screen'

export default function Terms() {
  return (
    <Screen
      title="Terms and privacy"
      intro="What we keep, and who else receives your data."
    >
      <section>
        <h2>Your bill</h2>
        <p>
          We never store the file. A PDF with text is read on your device.
          Photos and scanned PDFs are sent to OpenAI, which reads the numbers
          for us.
        </p>
        <p>
          Without an account, the numbers and your answers stay in this browser
          for 90 days. Choose <strong>Start over</strong> to remove them sooner.
        </p>
        <p>
          With an account, we keep your email, homes and bill numbers until you
          delete the account.
        </p>
      </section>
      <section>
        <h2>Companies that receive data</h2>
        <ul>
          <li>OpenAI reads bill photos and scanned PDFs.</li>
          <li>Google finds your address and the panels on your roof.</li>
          <li>
            The National Laboratory of the Rockies estimates solar production
            from your location and system size.
          </li>
          <li>Resend delivers sign-in emails.</li>
        </ul>
      </section>
      <section>
        <h2>Our estimates</h2>
        <p>
          Savings are estimates, not promises. Get a written quote and check
          with Southern California Edison before you sign anything.
        </p>
      </section>
    </Screen>
  )
}
