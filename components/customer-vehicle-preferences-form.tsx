"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type Preferences = {
  preferredMakes: string[];
  preferredBodyTypes: string[];
  minBudget: string | null;
  maxBudget: string | null;
  budgetCurrency: string | null;
  transmission: string | null;
  fuelType: string | null;
  intendedUse: string | null;
  updatedAt: string | null;
};

type Draft = {
  preferredMakes: string;
  preferredBodyTypes: string;
  minBudget: string;
  maxBudget: string;
  budgetCurrency: string;
  transmission: string;
  fuelType: string;
  intendedUse: string;
};

type Payload = { preferences?: Preferences; error?: string };

const EMPTY_DRAFT: Draft = {
  preferredMakes: "",
  preferredBodyTypes: "",
  minBudget: "",
  maxBudget: "",
  budgetCurrency: "",
  transmission: "",
  fuelType: "",
  intendedUse: "",
};

function toDraft(value: Preferences): Draft {
  return {
    preferredMakes: value.preferredMakes.join("\n"),
    preferredBodyTypes: value.preferredBodyTypes.join("\n"),
    minBudget: value.minBudget ?? "",
    maxBudget: value.maxBudget ?? "",
    budgetCurrency: value.budgetCurrency ?? "",
    transmission: value.transmission ?? "",
    fuelType: value.fuelType ?? "",
    intendedUse: value.intendedUse ?? "",
  };
}

function parseLabels(value: string): string[] {
  return value.split(/[\n,]/).map((item) => item.trim()).filter(Boolean);
}

export function CustomerVehiclePreferencesForm() {
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/customer/preferences", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json().catch(() => ({})) as Payload;
        if (cancelled) return;
        if (!response.ok || !data.preferences) {
          setError(data.error ?? "Your preferences could not be loaded.");
          return;
        }
        setDraft(toDraft(data.preferences));
        setUpdatedAt(data.preferences.updatedAt);
      })
      .catch(() => {
        if (!cancelled) setError("Your preferences could not be reached. Check your connection and try again.");
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  function update<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setNotice("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");

    const payload = {
      preferredMakes: parseLabels(draft.preferredMakes),
      preferredBodyTypes: parseLabels(draft.preferredBodyTypes),
      minBudget: draft.minBudget.trim() || null,
      maxBudget: draft.maxBudget.trim() || null,
      budgetCurrency: draft.minBudget.trim() || draft.maxBudget.trim() ? draft.budgetCurrency || null : null,
      transmission: draft.transmission || null,
      fuelType: draft.fuelType || null,
      intendedUse: draft.intendedUse || null,
    };

    try {
      const response = await fetch("/api/customer/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({})) as Payload;
      if (!response.ok || !data.preferences) {
        setError(data.error ?? "Your preferences could not be saved. Review your entries and try again.");
        return;
      }
      setDraft(toDraft(data.preferences));
      setUpdatedAt(data.preferences.updatedAt);
      setNotice("Your vehicle preferences have been saved.");
    } catch {
      setError("Your preferences could not be saved. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  const hasBudget = Boolean(draft.minBudget.trim() || draft.maxBudget.trim());

  return (
    <section className="account-card">
      <div className="account-card-heading">
        <div>
          <span className="eyebrow">PERSONALISE YOUR SEARCH</span>
          <h2>Vehicle preferences</h2>
          <p>Tell us what you like. These settings guide your experience; they never change automatically.</p>
        </div>
        {updatedAt ? <span className="account-updated">Updated {new Date(updatedAt).toLocaleDateString()}</span> : null}
      </div>

      {loading ? <p className="account-feedback">Loading your preferences…</p> : (
        <form className="account-preferences-form" onSubmit={save}>
          <div className="account-field">
            <label htmlFor="preferred-makes">Preferred makes</label>
            <textarea id="preferred-makes" rows={3} maxLength={1000} placeholder={"Toyota\nMercedes-Benz\nBMW"} value={draft.preferredMakes} onChange={(event) => update("preferredMakes", event.target.value)} />
            <small>Enter up to 10 makes, one per line or separated by commas.</small>
          </div>
          <div className="account-field">
            <label htmlFor="preferred-body-types">Preferred body types</label>
            <textarea id="preferred-body-types" rows={3} maxLength={1000} placeholder={"SUV\nSedan\nCoupe"} value={draft.preferredBodyTypes} onChange={(event) => update("preferredBodyTypes", event.target.value)} />
            <small>Enter up to 10 body types, one per line or separated by commas.</small>
          </div>

          <div className="account-field-group">
            <label className="account-field">
              <span>Minimum budget</span>
              <input type="text" inputMode="decimal" autoComplete="off" placeholder="e.g. 15000000" value={draft.minBudget} onChange={(event) => update("minBudget", event.target.value)} />
            </label>
            <label className="account-field">
              <span>Maximum budget</span>
              <input type="text" inputMode="decimal" autoComplete="off" placeholder="e.g. 45000000" value={draft.maxBudget} onChange={(event) => update("maxBudget", event.target.value)} />
            </label>
            <label className="account-field">
              <span>Budget currency</span>
              <select value={draft.budgetCurrency} required={hasBudget} onChange={(event) => update("budgetCurrency", event.target.value)}>
                <option value="">Choose currency</option>
                <option value="NGN">NGN — Nigerian naira</option>
                <option value="USD">USD — US dollar</option>
                <option value="GBP">GBP — Pound sterling</option>
                <option value="EUR">EUR — Euro</option>
                <option value="AED">AED — UAE dirham</option>
                <option value="CAD">CAD — Canadian dollar</option>
                <option value="CNY">CNY — Chinese yuan</option>
                <option value="JPY">JPY — Japanese yen</option>
                <option value="ZAR">ZAR — South African rand</option>
              </select>
            </label>
          </div>

          <div className="account-field-group">
            <label className="account-field">
              <span>Transmission</span>
              <select value={draft.transmission} onChange={(event) => update("transmission", event.target.value)}>
                <option value="">No preference</option>
                <option value="AUTOMATIC">Automatic</option>
                <option value="MANUAL">Manual</option>
                <option value="CVT">CVT</option>
                <option value="DCT">Dual-clutch (DCT)</option>
              </select>
            </label>
            <label className="account-field">
              <span>Fuel type</span>
              <select value={draft.fuelType} onChange={(event) => update("fuelType", event.target.value)}>
                <option value="">No preference</option>
                <option value="PETROL">Petrol</option>
                <option value="DIESEL">Diesel</option>
                <option value="HYBRID">Hybrid</option>
                <option value="PLUG_IN_HYBRID">Plug-in hybrid</option>
                <option value="ELECTRIC">Electric</option>
                <option value="CNG">CNG</option>
                <option value="LPG">LPG</option>
              </select>
            </label>
            <label className="account-field">
              <span>Intended use</span>
              <select value={draft.intendedUse} onChange={(event) => update("intendedUse", event.target.value)}>
                <option value="">No preference</option>
                <option value="EVERYDAY">Everyday driving</option>
                <option value="FAMILY">Family</option>
                <option value="BUSINESS">Business</option>
                <option value="OFF_ROAD">Off-road</option>
                <option value="LUXURY">Luxury</option>
                <option value="PERFORMANCE">Performance</option>
                <option value="COMMERCIAL">Commercial</option>
                <option value="OTHER">Other</option>
              </select>
            </label>
          </div>

          {error ? <p className="account-feedback account-feedback-error" role="alert">{error}</p> : null}
          {notice ? <p className="account-feedback account-feedback-success" role="status">{notice}</p> : null}
          <button className="button button-gold" type="submit" disabled={saving || loading}>{saving ? "Saving preferences…" : "Save preferences"}</button>
        </form>
      )}
    </section>
  );
}

export function CustomerAccountSecurity() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function signOut(path: "/api/customer/auth/logout" | "/api/customer/auth/logout-all") {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(path, { method: "POST" });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Sign-out could not be completed.");
        return;
      }
      router.replace("/account/sign-in");
      router.refresh();
    } catch {
      setError("Sign-out could not be reached. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/customer/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await response.json().catch(() => ({})) as { message?: string; error?: string };
      if (!response.ok) {
        setError(data.error ?? "Your password could not be changed.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setNotice(data.message ?? "Password changed. Please sign in again.");
    } catch {
      setError("Password change could not be reached. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="account-card account-security-card">
      <div className="account-card-heading">
        <div>
          <span className="eyebrow">ACCOUNT SECURITY</span>
          <h2>Password and sessions</h2>
          <p>Use a unique password and sign out of sessions you no longer need.</p>
        </div>
      </div>
      <form className="account-preferences-form" onSubmit={changePassword}>
        <div className="account-field-group">
          <label className="account-field">
            <span>Current password</span>
            <input type="password" autoComplete="current-password" maxLength={128} required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
          </label>
          <label className="account-field">
            <span>New password <small>12–128 characters</small></span>
            <input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
          </label>
        </div>
        {error ? <p className="account-feedback account-feedback-error" role="alert">{error}</p> : null}
        {notice ? <p className="account-feedback account-feedback-success" role="status">{notice} <Link href="/account/sign-in">Sign in again</Link></p> : null}
        <button className="button button-outline" type="submit" disabled={busy}>{busy ? "Updating…" : "Change password"}</button>
      </form>
      <div className="account-session-actions">
        <button className="mini-action" type="button" disabled={busy} onClick={() => signOut("/api/customer/auth/logout")}>Sign out on this device</button>
        <button className="mini-action" type="button" disabled={busy} onClick={() => signOut("/api/customer/auth/logout-all")}>Sign out of all sessions</button>
      </div>
    </section>
  );
}
