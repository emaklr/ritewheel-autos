"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { VehicleSummary } from "@/lib/vehicles";

type Mode = "saved" | "compare";
type CollectionSource = "checking" | "local" | "account";

type AccountGarageVehicle = VehicleSummary & {
  isPublished: boolean;
  publicStatus: "AVAILABLE" | "RESERVED" | "SOLD" | "UNAVAILABLE";
};

type AccountGarageItem = {
  id: string;
  savedAt: string;
  vehicle: AccountGarageVehicle;
};

const KEYS = {
  saved: "ritewheel.garage.saved.v1",
  compare: "ritewheel.compare.v1",
} as const;

function readSlugs(key: string): string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(value)
      ? [...new Set(value.filter((item): item is string => typeof item === "string"))].slice(0, key === KEYS.compare ? 3 : 50)
      : [];
  } catch {
    return [];
  }
}

function writeSlugs(key: string, slugs: string[]) {
  const limit = key === KEYS.compare ? 3 : 50;
  window.localStorage.setItem(key, JSON.stringify([...new Set(slugs)].slice(0, limit)));
  window.dispatchEvent(new Event("ritewheel-local-collection-updated"));
}

export function LocalVehicleCollection({ mode }: { mode: Mode }) {
  const [source, setSource] = useState<CollectionSource>("checking");
  const [slugs, setSlugs] = useState<string[]>([]);
  const [vehicles, setVehicles] = useState<VehicleSummary[]>([]);
  const [loadedKey, setLoadedKey] = useState("");
  const [error, setError] = useState("");
  const [accountItems, setAccountItems] = useState<AccountGarageItem[]>([]);
  const [accountCompareItems, setAccountCompareItems] = useState<VehicleSummary[]>([]);
  const [accountCursor, setAccountCursor] = useState<string | null>(null);
  const [accountError, setAccountError] = useState("");
  const [accountNotice, setAccountNotice] = useState("");
  const [guestSlugs, setGuestSlugs] = useState<string[]>([]);
  const [importingGuestSaves, setImportingGuestSaves] = useState(false);
  const [importNotice, setImportNotice] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [mutatingSlug, setMutatingSlug] = useState("");
  const [accountReload, setAccountReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const endpoint = mode === "saved" ? "/api/customer/garage?limit=50" : "/api/customer/comparison";
    fetch(endpoint, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) {
          if (response.status === 503) setAccountNotice("Account syncing is not available right now. Your browser-only collection is shown below.");
          else setAccountNotice("");
          if (!cancelled) setSource("local");
          return;
        }
        const data = await response.json() as { items: AccountGarageItem[] | VehicleSummary[]; nextCursor?: string | null };
        if (cancelled) return;
        if (mode === "saved") {
          setAccountItems(data.items as AccountGarageItem[]);
          setAccountCursor(data.nextCursor ?? null);
        } else {
          setAccountCompareItems(data.items as VehicleSummary[]);
        }
        setGuestSlugs(readSlugs(KEYS[mode]));
        setAccountNotice("");
        setSource("account");
      })
      .catch(() => {
        if (cancelled) return;
        setAccountNotice("Account syncing could not be reached. Your browser-only collection is shown below.");
        setSource("local");
      });
    return () => { cancelled = true; };
  }, [mode, accountReload]);

  useEffect(() => {
    if (source !== "local") return;

    const sync = () => setSlugs(readSlugs(KEYS[mode]));
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("ritewheel-local-collection-updated", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("ritewheel-local-collection-updated", sync);
    };
  }, [mode, source]);

  const currentKey = slugs.join(",");
  const localLoading = currentKey.length > 0 && loadedKey !== currentKey;
  const localVehicles = currentKey.length > 0 && loadedKey === currentKey ? vehicles : [];
  const currentError = currentKey.length > 0 && loadedKey === currentKey ? error : "";
  const accountVehicles = mode === "saved" ? accountItems.map((item) => item.vehicle) : accountCompareItems;
  const currentVehicles = source === "account" ? accountVehicles : localVehicles;
  const isLoading = source === "checking" || (source === "local" && localLoading);
  const isSaved = mode === "saved";

  useEffect(() => {
    if (source !== "local" || slugs.length === 0) return;

    const controller = new AbortController();
    const key = slugs.join(",");

    fetch(`/api/vehicles?slugs=${encodeURIComponent(key)}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Vehicles could not be loaded.");
        return response.json() as Promise<{ items: VehicleSummary[] }>;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setVehicles(data.items);
        setError("");
        setLoadedKey(key);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted || (reason instanceof Error && reason.name === "AbortError")) return;
        setError(reason instanceof Error ? reason.message : "Something went wrong.");
        setLoadedKey(key);
      });

    return () => controller.abort();
  }, [slugs, source]);

  async function remove(vehicleSlug: string) {
    if (source === "account") {
      setMutatingSlug(vehicleSlug);
      setAccountError("");
      try {
        const endpoint = mode === "saved" ? "/api/customer/garage" : "/api/customer/comparison";
        const response = await fetch(`${endpoint}?slug=${encodeURIComponent(vehicleSlug)}`, { method: "DELETE" });
        if (!response.ok) {
          const data = await response.json().catch(() => ({})) as { error?: string };
          setAccountError(data.error ?? "This vehicle could not be removed.");
          return;
        }
        if (mode === "saved") setAccountItems((items) => items.filter((item) => item.vehicle.slug !== vehicleSlug));
        else setAccountCompareItems((items) => items.filter((item) => item.slug !== vehicleSlug));
        window.dispatchEvent(new Event("ritewheel-local-collection-updated"));
      } catch {
        setAccountError("This vehicle could not be removed. Please try again.");
      } finally {
        setMutatingSlug("");
      }
      return;
    }

    const next = slugs.filter((slug) => slug !== vehicleSlug);
    if (mode === "saved") {
      writeSlugs(KEYS.saved, next);
    } else {
      window.localStorage.setItem(KEYS.compare, JSON.stringify(next.slice(0, 3)));
      window.dispatchEvent(new Event("ritewheel-local-collection-updated"));
    }
    setSlugs(next);
  }

  async function loadMore() {
    if (!accountCursor || loadingMore) return;
    setLoadingMore(true);
    setAccountError("");
    try {
      const response = await fetch(
        `/api/customer/garage?limit=50&cursor=${encodeURIComponent(accountCursor)}`,
        { cache: "no-store" },
      );
      if (!response.ok) throw new Error("More saved vehicles could not be loaded.");
      const data = await response.json() as {
        items: AccountGarageItem[];
        nextCursor: string | null;
      };
      setAccountItems((items) => [...items, ...data.items]);
      setAccountCursor(data.nextCursor);
    } catch (reason) {
      setAccountError(reason instanceof Error ? reason.message : "More saved vehicles could not be loaded.");
    } finally {
      setLoadingMore(false);
    }
  }

  async function importGuestItems() {
    if (guestSlugs.length === 0 || importingGuestSaves) return;
    setImportingGuestSaves(true);
    setImportNotice("");
    const remaining: string[] = [];
    let imported = 0;
    const endpoint = mode === "saved" ? "/api/customer/garage" : "/api/customer/comparison";
    for (const slug of guestSlugs) {
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug }),
        });
        if (response.ok) imported += 1;
        else remaining.push(slug);
      } catch { remaining.push(slug); }
    }
    writeSlugs(KEYS[mode], remaining);
    setGuestSlugs(remaining);
    const itemLabel = mode === "saved" ? "browser-saved vehicle" : "browser comparison vehicle";
    setImportNotice(remaining.length === 0
      ? `${imported} ${itemLabel}${imported === 1 ? "" : "s"} added to your account.`
      : `${imported} added; ${remaining.length} could not be moved and remain on this browser.`);
    setAccountReload((value) => value + 1);
    setImportingGuestSaves(false);
  }

  function retry() {
    if (source === "account") {
      setAccountReload((value) => value + 1);
      return;
    }
    setLoadedKey("");
    setError("");
    setSlugs(readSlugs(KEYS[mode]));
  }

  return (
    <section className="local-collection">
      <div className="section-heading">
        <div>
          <span className="eyebrow">{isSaved ? "YOUR SHORTLIST" : "MAKE A CONFIDENT CHOICE"}</span>
          <h1>{isSaved ? "My Garage" : "Compare vehicles"}</h1>
          <p>{isSaved
            ? source === "account"
              ? "Your saved vehicles are linked to your customer account and available across devices."
              : "Your guest saves stay on this browser. Customer account syncing becomes available when account access is enabled."
            : source === "account"
              ? "Your comparison is linked to your customer account and available across devices."
              : "Review up to three vehicles side by side. Your guest comparison stays on this browser."}</p>
        </div>
        <Link href="/inventory" className="button button-outline button-small">Explore inventory</Link>
      </div>

      {source === "account" && guestSlugs.length > 0 ? (
        <div className="collection-message">
          <p>
            You have {guestSlugs.length} vehicle{guestSlugs.length === 1 ? "" : "s"} {isSaved ? "saved on this browser" : "in your browser comparison"}.
            They have not been moved to your account automatically.
          </p>
          <button
            type="button"
            className="mini-action"
            onClick={importGuestItems}
            disabled={importingGuestSaves}
          >
            {importingGuestSaves ? "Adding to your account…" : isSaved ? "Add browser saves to my account" : "Add browser comparison to my account"}
          </button>
        </div>
      ) : null}
      {accountNotice ? <p className="collection-message">{accountNotice}</p> : null}
      {importNotice ? <p className="collection-message" role="status">{importNotice}</p> : null}

      {isLoading ? <p className="collection-message">Loading your vehicles…</p> : null}
      {source === "local" && currentError ? (
        <p className="collection-message">
          {currentError} <button type="button" onClick={retry}>Retry</button>
        </p>
      ) : null}
      {source === "account" && accountError ? (
        <p className="collection-message" role="alert">
          {accountError} <button type="button" onClick={retry}>Retry</button>
        </p>
      ) : null}

      {!isLoading && !currentError && !accountError && currentVehicles.length === 0 ? (
        <div className="empty-state">
          <h3>{isSaved ? "Your Garage is ready." : "Nothing to compare yet."}</h3>
          <p>{isSaved
            ? "Save a vehicle from the catalogue and it will appear here."
            : "Choose up to three vehicles from Inventory to compare their details."}</p>
          <Link href="/inventory" className="button button-gold">Browse vehicles →</Link>
        </div>
      ) : null}

      {currentVehicles.length > 0 ? (
        <div className={isSaved ? "vehicle-grid" : "comparison-grid"}>
          {currentVehicles.map((vehicle) => {
            const accountVehicle = vehicle as AccountGarageVehicle;
            const status = source === "account" ? accountVehicle.publicStatus : vehicle.status;
            return (
              <article key={vehicle.slug} className="collection-card">
                <Link href={`/vehicles/${vehicle.slug}`} className="collection-card-title">
                  <span>{vehicle.year} · {vehicle.bodyType}</span>
                  <strong>{vehicle.make} {vehicle.model}</strong>
                </Link>
                <div className="collection-card-details">
                  <span>{vehicle.condition}</span>
                  <span>{vehicle.transmission ?? "Transmission not provided"}</span>
                  <span>{vehicle.fuelType ?? "Fuel not provided"}</span>
                  <span>{vehicle.seats ? `${vehicle.seats} seats` : "Seating not provided"}</span>
                  <span>{vehicle.price === null
                    ? "Price on request"
                    : new Intl.NumberFormat("en-NG", { style: "currency", currency: vehicle.currency, maximumFractionDigits: 0 }).format(vehicle.price)}</span>
                  {vehicle.isDemo ? <small>Demo listing · Illustrative data</small> : null}
                </div>
                {status !== "AVAILABLE" ? <span className="badge badge-reserved">{status}</span> : null}
                <button
                  type="button"
                  className="mini-action"
                  onClick={() => remove(vehicle.slug)}
                  disabled={mutatingSlug === vehicle.slug}
                >
                  {mutatingSlug === vehicle.slug ? "Removing…" : "Remove"}
                </button>
              </article>
            );
          })}
        </div>
      ) : null}

      {source === "account" && isSaved && accountCursor ? (
        <p className="collection-message">
          <button type="button" className="mini-action" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? "Loading…" : "Load more saved vehicles"}
          </button>
        </p>
      ) : null}

      {source === "local" ? (
        <p className="demo-notice">
          Guest Garage and comparison are local to this browser. Clearing browser storage or using another device will not preserve these items.
        </p>
      ) : null}
    </section>
  );
}
