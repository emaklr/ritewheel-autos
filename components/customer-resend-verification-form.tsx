"use client";

import Link from "next/link";
import { useState } from "react";

export function CustomerResendVerificationForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/customer/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await response.json().catch(() => ({})) as { message?: string; error?: string };
      if (!response.ok) {
        setError(data.error ?? "The request could not be completed. Please try again.");
        return;
      }
      setNotice(data.message ?? "If an active unverified account exists for this address, a verification email will be sent.");
    } catch {
      setError("The request could not be reached. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="account-form" onSubmit={submit}>
      <label className="account-field">
        <span>Email address</span>
        <input type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} />
      </label>
      {error ? <p className="account-feedback account-feedback-error" role="alert">{error}</p> : null}
      {notice ? <p className="account-feedback account-feedback-success" role="status">{notice}</p> : null}
      <button className="button button-gold account-submit" type="submit" disabled={busy}>{busy ? "Sending…" : "Send verification link"}</button>
      <div className="account-form-links"><Link href="/account/sign-in">Back to sign in</Link></div>
    </form>
  );
}
