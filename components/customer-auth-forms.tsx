"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type ApiPayload = {
  ok?: boolean;
  message?: string;
  error?: string;
};

async function readPayload(response: Response): Promise<ApiPayload> {
  return response.json().catch(() => ({})) as Promise<ApiPayload>;
}

export function CustomerSignInForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/customer/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const result = await readPayload(response);
      if (!response.ok) {
        setError(result.error ?? "Sign-in could not be completed. Please try again.");
        return;
      }
      router.replace(nextPath);
      router.refresh();
    } catch {
      setError("Sign-in could not be reached. Check your connection and try again.");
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
      <label className="account-field">
        <span>Password</span>
        <input type="password" autoComplete="current-password" maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} />
      </label>
      {error ? <p className="account-feedback account-feedback-error" role="alert">{error}</p> : null}
      <button className="button button-gold account-submit" type="submit" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
      <div className="account-form-links">
        <Link href="/account/forgot-password">Forgot your password?</Link>
        <span>New to Ritewheel? <Link href="/account/register">Create an account</Link></span>
      </div>
    </form>
  );
}

export function CustomerRegistrationForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/customer/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone: phone || undefined, password }),
      });
      const result = await readPayload(response);
      if (!response.ok) {
        setError(result.error ?? "Registration could not be completed. Please try again.");
        return;
      }
      setNotice(result.message ?? "If registration can be completed for this address, a verification email will be sent.");
    } catch {
      setError("Registration could not be reached. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="account-form" onSubmit={submit}>
      <label className="account-field">
        <span>Full name</span>
        <input autoComplete="name" minLength={2} maxLength={100} required value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label className="account-field">
        <span>Email address</span>
        <input type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} />
      </label>
      <label className="account-field">
        <span>Phone number <small>Optional</small></span>
        <input type="tel" autoComplete="tel" maxLength={30} value={phone} onChange={(event) => setPhone(event.target.value)} />
      </label>
      <label className="account-field">
        <span>Password <small>12–128 characters</small></span>
        <input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} />
      </label>
      {error ? <p className="account-feedback account-feedback-error" role="alert">{error}</p> : null}
      {notice ? <p className="account-feedback account-feedback-success" role="status">{notice} Check your inbox for the verification link before signing in.</p> : null}
      <button className="button button-gold account-submit" type="submit" disabled={busy}>
        {busy ? "Creating account…" : "Create account"}
      </button>
      <p className="account-form-note">You must verify your email address before you can sign in.</p>
      <div className="account-form-links"><span>Already registered? <Link href="/account/sign-in">Sign in</Link></span></div>
    </form>
  );
}

export function CustomerForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/customer/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = await readPayload(response);
      if (!response.ok) {
        setError(result.error ?? "The request could not be completed. Please try again.");
        return;
      }
      setNotice(result.message ?? "If an active verified account exists for this address, a password reset email will be sent.");
    } catch {
      setError("Password recovery could not be reached. Check your connection and try again.");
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
      <button className="button button-gold account-submit" type="submit" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</button>
      <div className="account-form-links"><Link href="/account/sign-in">Back to sign in</Link></div>
    </form>
  );
}

export function CustomerResetPasswordForm({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (password !== confirmation) {
      setError("The passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/customer/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const result = await readPayload(response);
      if (!response.ok) {
        setError(result.error ?? "Your password could not be reset. Request a new link and try again.");
        return;
      }
      setNotice(result.message ?? "Your password has been reset. Sign in with your new password.");
    } catch {
      setError("Password reset could not be reached. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!token) return <p className="account-feedback account-feedback-error" role="alert">This reset link is incomplete. Request a new one.</p>;

  return (
    <form className="account-form" onSubmit={submit}>
      <label className="account-field">
        <span>New password</span>
        <input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} />
      </label>
      <label className="account-field">
        <span>Confirm new password</span>
        <input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
      </label>
      {error ? <p className="account-feedback account-feedback-error" role="alert">{error}</p> : null}
      {notice ? <p className="account-feedback account-feedback-success" role="status">{notice} <Link href="/account/sign-in">Go to sign in</Link></p> : null}
      <button className="button button-gold account-submit" type="submit" disabled={busy || Boolean(notice)}>{busy ? "Resetting…" : "Reset password"}</button>
    </form>
  );
}

export function CustomerVerifyEmailStatus({ token }: { token: string }) {
  const [state, setState] = useState<"checking" | "success" | "error">("checking");
  const [message, setMessage] = useState("Checking your verification link…");

  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setState("error");
      setMessage("This verification link is incomplete. Request a new one.");
      return () => { cancelled = true; };
    }

    fetch("/api/customer/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    }).then(async (response) => {
      const result = await readPayload(response);
      if (cancelled) return;
      if (!response.ok) {
        setState("error");
        setMessage(result.error ?? "This verification link is invalid or has expired. Request a new one.");
        return;
      }
      setState("success");
      setMessage(result.message ?? "Your email address has been verified. You can now sign in.");
    }).catch(() => {
      if (cancelled) return;
      setState("error");
      setMessage("Email verification could not be reached. Please try again.");
    });

    return () => { cancelled = true; };
  }, [token]);

  return (
    <div className="account-verification">
      <span className={"account-verification-mark " + (state === "success" ? "is-success" : state === "error" ? "is-error" : "")} aria-hidden="true">
        {state === "checking" ? "…" : state === "success" ? "✓" : "!"}
      </span>
      <p className={state === "error" ? "account-feedback account-feedback-error" : state === "success" ? "account-feedback account-feedback-success" : "account-feedback"} role="status">{message}</p>
      {state === "success" ? <Link href="/account/sign-in" className="button button-gold">Continue to sign in</Link> : null}
      {state === "error" ? <Link href="/account/resend-verification" className="text-link">Request another verification email</Link> : null}
    </div>
  );
}
