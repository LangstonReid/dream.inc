import { MarketingShell } from '@/components/marketing-shell';
import { Eyebrow } from '@/components/dream';

const privacyEmail = 'hello@dream.inc';

export default function Privacy() {
  return (
    <MarketingShell>
      <article className="wrap py-14 md:py-20">
        <div className="mx-auto max-w-3xl">
          <Eyebrow>Your information, respected</Eyebrow>
          <h1 className="h1 mt-5">Privacy at Dream</h1>
          <p className="mt-6 text-[20px] leading-relaxed text-ink-2">
            We do not sell any of your data. Your profile is private to you and the organizations you choose to join.
          </p>
          <p className="mt-4 text-ink-2">
            Request deletion anytime: <a className="tlink" data-testid="link-privacy-email" href={`mailto:${privacyEmail}?subject=${encodeURIComponent('Delete my Dream data')}`}>{privacyEmail}</a>.
          </p>
          <p className="caption mt-5">Last updated November 18, 2026</p>
          <aside className="mt-8 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900" role="note">
            About this notice: this is a general explanation of Dream’s privacy practices, not legal advice.
          </aside>
          <div className="mt-10 space-y-9 text-[16px] leading-relaxed text-ink-2 [&_h2]:mb-3 [&_h2]:text-[24px] [&_h2]:text-ink [&_p+p]:mt-3 [&_li]:mt-2">
            <section aria-labelledby="privacy-information">
              <h2 id="privacy-information">What we collect and why</h2>
              <p>Dream helps people exchange opportunities within their communities. We use your account details, the profile information you approve, your Dreams and Gives, your organization memberships, and your match responses to run the service and connect you with relevant opportunities.</p>
              <p>Basic service and security logs help us keep accounts safe and fix problems. We do not use your information to build an advertising profile.</p>
            </section>
            <section aria-labelledby="privacy-no-sale">
              <h2 id="privacy-no-sale">Your data is never for sale</h2>
              <p>We do not sell, rent or trade your personal data, experience data, Dreams, Gives or contact details. We do not share them with advertisers or data brokers.</p>
            </section>
            <section aria-labelledby="privacy-visibility">
              <h2 id="privacy-visibility">Who can see your information</h2>
              <p>Your personal profile is not a public directory. Authorized organizers can see the approved member information needed to run their organization’s community. Members you are introduced to can see the relevant profile details shared for that connection.</p>
              <p>Joining one organization does not give it access to your activity in another. Unrelated organizations and people outside your community cannot browse your private profile. An invitation page may show event details and anonymous opportunity categories, but not private member profiles.</p>
              <p>Organizers are responsible for how they handle information they receive or export for their own communities.</p>
            </section>
            <section aria-labelledby="privacy-background">
              <h2 id="privacy-background">You control what goes on your profile</h2>
              <p>Your original pasted background, its organized overview and résumé files stay in your browser. The Dream and Give text you approve is processed by a third-party service we use to find matches. We do not sell your data.</p>
              <p>Local drafts can remain on your device until you clear them. If you use a shared device, clear your browser’s stored Dream data when you finish.</p>
            </section>
            <section aria-labelledby="privacy-providers">
              <h2 id="privacy-providers">Services that help operate Dream</h2>
              <ul className="list-disc pl-5">
                <li><strong>Supabase:</strong> account authentication and storage of approved account, community and matching information.</li>
                <li><strong>Replit and Vercel:</strong> hosting and deployment infrastructure, including the requests and operational logs needed to serve the platform.</li>
                <li><strong>Matching service:</strong> a third-party provider processes the Dream and Give text you approve to find relevant introductions. Your original background text and résumé files are not sent to that provider.</li>
              </ul>
              <p>Infrastructure providers process data to deliver the service; they are not recipients of a sale of your data. Information may also need to be disclosed when required by law or to protect the service and its users.</p>
            </section>
            <section aria-labelledby="privacy-security">
              <h2 id="privacy-security">How we protect your information</h2>
              <ul className="list-disc pl-5">
                <li><strong>Organization boundaries:</strong> access checks separate private records between communities.</li>
                <li><strong>Role-based access:</strong> members and organizers receive the access appropriate to their role, rather than unrestricted access to everyone’s information.</li>
                <li><strong>Database protections:</strong> row-level security restricts reads, anonymous visitors cannot read private tables, and direct browser writes to those tables are blocked.</li>
                <li><strong>Server-only credentials:</strong> sensitive service credentials are kept out of the browser, and private data changes go through authorized server operations.</li>
              </ul>
              <p>Independent security certifications are a future goal. We do not currently claim a certification or a completed independent security audit. These access controls are safeguards, not a guarantee that any system can be completely risk-free.</p>
              <p>Session storage and cookies support sign-in and preferences. Browser storage also keeps local onboarding drafts. We do not use advertising cookies to sell or trade your information.</p>
            </section>
            <section aria-labelledby="privacy-delete">
              <h2 id="privacy-delete">Ask us to delete your data, anytime</h2>
              <p>Removing a Dream or Give removes its words from matching. Earlier versions may remain in your account’s private history until you delete your account. Account deletion erases those versions, labels, embeddings and scores; only anonymized match records are retained.</p>
              <p>Email <a className="tlink" href={`mailto:${privacyEmail}?subject=${encodeURIComponent('Delete my Dream data')}`}>{privacyEmail}</a> at any time to request deletion of your account and associated personal data. You can also request access, a correction or a copy of your data.</p>
              <p>Include the email address you use for Dream and the name of your organization so we can locate your records. Never send your password. We may ask you to verify ownership before acting on a request.</p>
              <p>We will delete or anonymize the personal data covered by a verified request, subject to applicable legal retention requirements, and explain any information we must retain. Clearing copies stored locally in your browser remains in your control.</p>
              <p>If you delete your account, your message text is replaced with “Message removed.” The conversation remains for the other member, without your profile details.</p>
            </section>
            <section aria-labelledby="privacy-contact">
              <h2 id="privacy-contact">Questions and updates</h2>
              <p>Questions about privacy, an organization’s handling of your information, or information submitted without appropriate permission? Write to <a className="tlink" href={`mailto:${privacyEmail}`}>{privacyEmail}</a>.</p>
              <p>We will update the date on this page when the notice changes and communicate material changes through the service or your account email where appropriate.</p>
            </section>
          </div>
        </div>
      </article>
    </MarketingShell>
  );
}
