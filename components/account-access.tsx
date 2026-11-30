import Link from "next/link";

export function AccountFeatureUnavailable() {
  return (
    <section className="account-unavailable" aria-labelledby="account-unavailable-title">
      <span className="eyebrow">RITEWHEEL CUSTOMER ACCOUNTS</span>
      <h1 id="account-unavailable-title">Your account space is getting ready.</h1>
      <p>
        We are preparing secure sign-in, saved vehicle preferences and cross-device access.
        You can continue browsing and saving vehicles on this device in the meantime.
      </p>
      <div className="account-actions">
        <Link href="/inventory" className="button button-gold">Explore inventory <span aria-hidden="true">↗</span></Link>
        <Link href="/garage" className="button button-outline">Open My Garage</Link>
      </div>
    </section>
  );
}

export function AccountFormHeading({ eyebrow, title, description }: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="account-form-heading">
      <span className="eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
  );
}
