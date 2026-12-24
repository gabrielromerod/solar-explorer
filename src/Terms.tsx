import { digitalOnly } from './bill/read'
import Screen from './ui/Screen'

export default function Terms() {
  return (
    <Screen title="Terms and privacy" intro="Effective December 23, 2026">
      <section>
        <h2>Using Solar Explorer</h2>
        <p>
          Solar Explorer is an independent educational project by Gabriel
          Romero. It is not affiliated with Southern California Edison (SCE) or
          Google. Only submit bills and property information you have permission
          to use. Keep sign-in links private and respect usage limits.
        </p>
        <p>
          Your report estimates solar production, costs, credits and savings.
          Weather, shading, equipment, usage and rate changes can affect your
          actual bill. Check rates with SCE and get a written assessment from a
          qualified installer before buying equipment.
        </p>
      </section>
      <section>
        <h2>What happens to your bill</h2>
        <p>
          {digitalOnly
            ? 'This site accepts digital SCE PDFs only. Your browser reads the PDF on your device.'
            : 'Your browser reads digital PDFs on your device. Photos and scanned pages go to Meta for reading.'}{' '}
          We receive extracted details such as your address, billing dates,
          electricity use, rates and charges to prepare your report. Solar
          Explorer does not save the original file.
        </p>
        <p>
          We keep your sign-in email and any saved home details, answers and
          saved bill figures until you delete your account. Check your
          information in Your homes. Account deletion removes saved records from
          our active database. Separate security records and any backup copies
          may remain after deletion.
        </p>
      </section>
      <section>
        <h2>Cookies and browser storage</h2>
        <p>
          We use essential cookies for sign-in and to limit abuse. Your sign-in
          session lasts seven days and can renew as you use the app. Sign out on
          shared devices.
        </p>
        <p>
          The solar_guest cookie identifies a guest for up to 400 days. To
          enforce free limits, our server keeps a guest identifier, usage
          counters and a keyed fingerprint of the bill dates, house number and
          ZIP code. Guest records are set to expire after 400 days. We also use
          your IP address for short-term request limits.
        </p>
        <p>
          Your browser can restore a draft for 90 days after its last save.
          Sample drafts use tab storage. Choose <strong>Start over</strong> to
          clear your draft, or clear site data in your browser to remove local
          storage and cookies. Neither action deletes saved homes or server
          limits. Blocking cookies can prevent sign-in.
        </p>
        <p>
          We don’t sell personal data or use advertising cookies. We don’t track
          you across websites or change our behavior for Do Not Track signals.
          Google may collect activity across sites that use its services under
          its own privacy policy.
        </p>
      </section>
      <section>
        <h2>Who receives information</h2>
        <ul>
          {!digitalOnly && (
            <li>
              Meta processes bill images and may retain them to operate and
              protect its service.
            </li>
          )}
          <li>
            Google receives address searches, map requests, your IP address and
            location details to find your roof and help evaluate solar panels or
            a battery. We discard estimates older than 30 days when reopening a
            draft. You can save a panel count you confirm.
          </li>
          <li>
            The National Laboratory of the Rockies uses location and system
            details to estimate production with PVWatts. We cache results using
            rounded inputs for 30 days.
          </li>
          <li>
            Resend receives your email address and sign-in message to deliver
            your private link.
          </li>
        </ul>
        <p>
          Google Maps features are subject to{' '}
          <a href="https://maps.google.com/help/terms_maps/">
            Google Maps terms
          </a>{' '}
          and the{' '}
          <a href="https://policies.google.com/privacy">
            Google privacy policy
          </a>
          .
        </p>
      </section>
      <section>
        <h2>Privacy requests and changes</h2>
        <p>
          For access, corrections or deletion, contact{' '}
          <a href="mailto:privacy@solarexplorer.top">
            privacy@solarexplorer.top
          </a>
          . Don’t send bills, account numbers or sign-in links. We may need to
          verify your identity.
        </p>
        <p>
          We will post changes here with a new effective date and describe
          material changes on this page.
        </p>
      </section>
    </Screen>
  )
}
