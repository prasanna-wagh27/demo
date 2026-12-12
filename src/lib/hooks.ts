import { useEffect, useState, useSyncExternalStore } from "react";
import { type Books, buildBooks } from "./books";
import type { DemoState } from "./store";
import { sync } from "./sync";

export const useDemoState = () => useSyncExternalStore(sync.subscribe, sync.getState);
export const useSyncStatus = () => useSyncExternalStore(sync.subscribe, sync.getStatus);

/** Re-renders every `ms` so "x min ago" style values and the today filter stay fresh. */
export function useNow(ms = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

export type Role = "office" | "godown";

function parseRole(): Role {
  return /godown/i.test(location.hash) ? "godown" : "office";
}

/** Role lives in the URL hash, so each tab/phone can be a different role against the same data. */
export function useRole(): [Role, (r: Role) => void] {
  const [role, setRole] = useState<Role>(parseRole);
  useEffect(() => {
    const on = () => setRole(parseRole());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return [
    role,
    (r) => {
      if (r !== role) location.hash = `/${r}`;
    },
  ];
}

let booksCache: { state: DemoState; books: Books } | null = null;

/** Ledgers for the current state. Computed once per state change and shared by every component. */
export function useBooks(): Books {
  const state = useDemoState();
  if (booksCache?.state !== state) booksCache = { state, books: buildBooks(state) };
  return booksCache.books;
}
