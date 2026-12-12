import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { loadDevanagari } from "./fonts";
import type { Role } from "./hooks";
import type { MaterialKey, Unit } from "./store";
import { DICTIONARIES, type Key, type Lang } from "./translations";

const KEY = "gdd:lang";
/** Office defaults to English, the Godown screen to Marathi for the kamgars. */
const DEFAULTS: Record<Role, Lang> = { office: "en", godown: "mr" };

type Saved = Partial<Record<Role, Lang>>;

function load(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Saved;
    return { office: v.office === "mr" ? "mr" : v.office === "en" ? "en" : undefined, godown: v.godown === "en" ? "en" : v.godown === "mr" ? "mr" : undefined };
  } catch {
    return {};
  }
}

export const UNIT_KEYS: Record<Unit, [Key, Key]> = {
  bag: ["unit.bag", "unit.bags"],
  brass: ["unit.brass", "unit.brass"],
  ton: ["unit.ton", "unit.ton"],
  kg: ["unit.kg", "unit.kg"],
  piece: ["unit.piece", "unit.pieces"],
};

interface I18n {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: Key, vars?: Record<string, string | number>) => string;
  material: (m: MaterialKey) => string;
  unit: (u: Unit, qty: number) => string;
}

const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ role, children }: { role: Role; children: ReactNode }) {
  const [saved, setSaved] = useState<Saved>(load);
  const lang = saved[role] ?? DEFAULTS[role];

  useEffect(() => {
    document.documentElement.lang = lang === "mr" ? "mr" : "en-IN";
    if (lang === "mr") void loadDevanagari();
  }, [lang]);

  const setLang = useCallback(
    (l: Lang) => {
      setSaved((prev) => {
        const next = { ...prev, [role]: l };
        try {
          localStorage.setItem(KEY, JSON.stringify(next));
        } catch {
          /* ignore */
        }
        return next;
      });
    },
    [role],
  );

  const value = useMemo<I18n>(() => {
    const dict: Record<string, string> = DICTIONARIES[lang];
    const t: I18n["t"] = (key, vars) => {
      let s = dict[key] ?? key;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
      return s;
    };
    return {
      lang,
      setLang,
      t,
      material: (m) => t(`mat.${m}`),
      unit: (u, qty) => t(UNIT_KEYS[u][qty === 1 ? 0 : 1]),
    };
  }, [lang, setLang]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n outside provider");
  return v;
}
