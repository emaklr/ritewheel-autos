"use client";

import { useEffect, useState } from "react";

const SAVED_KEY = "ritewheel.garage.saved.v1";
const COMPARE_KEY = "ritewheel.compare.v1";

function readIds(key: string): string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(value)
      ? [...new Set(value.filter((item): item is string => typeof item === "string"))]
      : [];
  } catch {
    return [];
  }
}

function writeIds(key: string, ids: string[]) {
  window.localStorage.setItem(key, JSON.stringify([...new Set(ids)]));
  window.dispatchEvent(new Event("ritewheel-local-collection-updated"));
}

async function readAccountSavedState(vehicleSlug: string): Promise<boolean | null> {
  try {
    const response = await fetch(
      `/api/customer/garage?slug=${encodeURIComponent(vehicleSlug)}`,
      { cache: "no-store" },
    );
    if (!response.ok) return null;
    const data = await response.json() as { saved?: unknown };
    return data.saved === true;
  } catch {
    return null;
  }
}

async function readAccountComparedState(vehicleSlug: string): Promise<boolean | null> {
  try {
    const response = await fetch(`/api/customer/comparison?slug=${encodeURIComponent(vehicleSlug)}`, { cache: "no-store" });
    if (!response.ok) return null;
    const data = await response.json() as { compared?: unknown };
    return data.compared === true;
  } catch { return null; }
}

export function VehicleCardActions({ vehicleSlug, variant = "default" }: { vehicleSlug: string; variant?: "default" | "concierge" }) {
  const [saved, setSaved] = useState(false);
  const [accountMode, setAccountMode] = useState(false);
  const [accountComparisonMode, setAccountComparisonMode] = useState(false);
  const [compared, setCompared] = useState(false);
  const [comparisonSaving, setComparisonSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function sync() {
      const [accountSaved, accountCompared] = await Promise.all([
        readAccountSavedState(vehicleSlug),
        readAccountComparedState(vehicleSlug),
      ]);
      if (cancelled) return;
      setAccountMode(accountSaved !== null);
      setAccountComparisonMode(accountCompared !== null);
      setSaved(accountSaved ?? readIds(SAVED_KEY).includes(vehicleSlug));
      setCompared(accountCompared ?? readIds(COMPARE_KEY).includes(vehicleSlug));
      setReady(true);
    }

    void sync();

    const onCollectionUpdated = () => {
      setCompared(readIds(COMPARE_KEY).includes(vehicleSlug));
      void sync();
    };
    window.addEventListener("storage", onCollectionUpdated);
    window.addEventListener("ritewheel-local-collection-updated", onCollectionUpdated);

    return () => {
      cancelled = true;
      window.removeEventListener("storage", onCollectionUpdated);
      window.removeEventListener("ritewheel-local-collection-updated", onCollectionUpdated);
    };
  }, [vehicleSlug]);

  async function toggleSaved() {
    if (!ready || saving) return;
    const nextSaved = !saved;
    setSaving(true);

    try {
      if (accountMode) {
        const response = nextSaved
          ? await fetch("/api/customer/garage", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ slug: vehicleSlug }),
            })
          : await fetch(`/api/customer/garage?slug=${encodeURIComponent(vehicleSlug)}`, {
              method: "DELETE",
            });

        if (!response.ok) {
          const data = await response.json().catch(() => ({})) as { error?: string };
          setMessage(data.error ?? "Your Garage could not be updated. Please try again.");
          return;
        }

        setSaved(nextSaved);
        setMessage(nextSaved
          ? "Saved to your account and synced across devices."
          : "Removed from your account Garage.");
      } else {
        const ids = readIds(SAVED_KEY);
        const next = nextSaved
          ? [...ids, vehicleSlug]
          : ids.filter((id) => id !== vehicleSlug);
        writeIds(SAVED_KEY, next);
        setSaved(nextSaved);
        setMessage(nextSaved
          ? "Saved to My Garage on this browser."
          : "Removed from My Garage.");
      }

      window.dispatchEvent(new Event("ritewheel-local-collection-updated"));
    } catch {
      setMessage("Your Garage could not be updated. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleCompare() {
    if (!ready || comparisonSaving) return;
    const nextCompared = !compared;
    setComparisonSaving(true);
    try {
      if (accountComparisonMode) {
        const response = nextCompared
          ? await fetch("/api/customer/comparison", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ slug: vehicleSlug }),
            })
          : await fetch(`/api/customer/comparison?slug=${encodeURIComponent(vehicleSlug)}`, { method: "DELETE" });
        if (!response.ok) {
          const data = await response.json().catch(() => ({})) as { error?: string };
          setMessage(data.error ?? "Your comparison could not be updated. Please try again.");
          return;
        }
        setCompared(nextCompared);
        setMessage(nextCompared ? "Added to your account comparison and synced across devices." : "Removed from your account comparison.");
      } else {
        const ids = readIds(COMPARE_KEY);
        if (!nextCompared) {
          writeIds(COMPARE_KEY, ids.filter((id) => id !== vehicleSlug));
          setCompared(false);
          setMessage("Removed from comparison.");
          return;
        }
        if (ids.length >= 3) {
          setMessage("You can compare up to three vehicles at a time.");
          return;
        }
        writeIds(COMPARE_KEY, [...ids, vehicleSlug]);
        setCompared(true);
        setMessage("Added to comparison.");
      }
      window.dispatchEvent(new Event("ritewheel-local-collection-updated"));
    } catch {
      setMessage("Your comparison could not be updated. Please try again.");
    } finally { setComparisonSaving(false); }
  }

  return (
    <div className="vehicle-card-actions">
      <button
        type="button"
        className={saved ? "mini-action is-active" : "mini-action"}
        onClick={toggleSaved}
        aria-pressed={saved}
        disabled={!ready || saving}
      >
        <span aria-hidden="true">{saved ? "♥" : "♡"}</span>{" "}
        {saving
          ? "Saving…"
          : !ready
            ? "Checking…"
            : saved
              ? (variant === "concierge" ? "Saved to My Garage" : "Saved")
              : (variant === "concierge" ? "Save to My Garage" : "Save")}
      </button>
      <button
        type="button"
        className={compared ? "mini-action is-active" : "mini-action"}
        onClick={toggleCompare}
        aria-pressed={compared}
        disabled={!ready || comparisonSaving}
      >
        <span aria-hidden="true">⇄</span> {comparisonSaving ? "Updating…" : compared ? "Comparing" : "Compare"}
      </button>
      <span className="sr-only" role="status" aria-live="polite">{message}</span>
    </div>
  );
}
