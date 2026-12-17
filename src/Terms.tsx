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
          Photos and scanned PDFs are sent to Meta, which reads the numbers for
          us.
        </p>
        <p>
          Without an account, the numbers and your answers stay in this browser
          for 90 days. Choose <strong>Start over</strong> to remove them sooner.
        </p>
        <p>
          With an account, we keep your email, homes, answers and bill numbers
          in our database until you delete the account. Nightly backups can hold
          them for up to 14 more days after that.
        </p>
      </section>
      <section>
        <h2>Companies that receive data</h2>
        <ul>
          <li>
            Meta reads bill photos and scanned PDFs. Meta says it doesn’t use
            them to train its models. Its terms let it keep them as long as it
            needs to run and protect the service, without a fixed limit.
          </li>
          <li>
            Google suggests addresses as you type, shows the map and finds the
            panels and the shape of your roof. Your browser connects to Google
            for the first two, so Google also gets your IP address.
          </li>
          <li>
            The National Laboratory of the Rockies estimates solar production
            from your location, system size and the slope and direction of your
            roof.
          </li>
          <li>Resend delivers sign-in emails.</li>
        </ul>
        <p>
          The map and address search are part of Google Maps. By using them you
          accept{' '}
          <a href="https://maps.google.com/help/terms_maps/">Google’s terms</a>{' '}
          and <a href="https://policies.google.com/privacy">privacy policy</a>.
        </p>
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
