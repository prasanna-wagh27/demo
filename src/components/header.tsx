import { BuildingsIcon, DevicesIcon, WarehouseIcon } from "@phosphor-icons/react";
import { STORE } from "@/lib/config";
import { type Role, useSyncStatus } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { LogoGlyph } from "./logo";

function RoleSwitch({ role, onRole, className }: { role: Role; onRole: (r: Role) => void; className?: string }) {
  const { t } = useI18n();
  const items: { id: Role; Icon: typeof BuildingsIcon }[] = [
    { id: "office", Icon: BuildingsIcon },
    { id: "godown", Icon: WarehouseIcon },
  ];
  return (
    <div role="group" aria-label={t("role.switch")} className={cn("flex gap-1 rounded-2xl bg-muted p-1", className)}>
      {items.map(({ id, Icon }) => {
        const active = role === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            onClick={() => onRole(id)}
            className={cn(
              "flex h-12 flex-1 items-center justify-center gap-2 rounded-xl px-5 text-base font-bold transition-colors md:h-11 md:min-w-36",
              active ? "bg-card text-foreground shadow-[0_1px_3px_rgba(0,0,0,0.12)]" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon weight={active ? "fill" : "regular"} className={cn("size-5", active && "text-primary")} />
            {t(`role.${id}`)}
          </button>
        );
      })}
    </div>
  );
}

function LangToggle() {
  const { lang, setLang, t } = useI18n();
  const opts = [
    { id: "mr", label: "मराठी" },
    { id: "en", label: "EN" },
  ] as const;
  return (
    <div role="group" aria-label={t("lang.label")} className="flex gap-0.5 rounded-xl bg-muted p-1">
      {opts.map((o) => (
        <button
          key={o.id}
          type="button"
          lang={o.id}
          aria-pressed={lang === o.id}
          onClick={() => setLang(o.id)}
          className={cn(
            "h-10 min-w-11 rounded-lg px-3 text-[15px] font-bold transition-colors",
            lang === o.id ? "bg-ink text-white" : "text-body hover:bg-card",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SyncButton({ onClick }: { onClick: () => void }) {
  const { t } = useI18n();
  const { room, conn } = useSyncStatus();
  const ok = conn === "local" || conn === "online";
  const label =
    conn === "connecting"
      ? t("sync.connecting")
      : conn === "offline"
        ? t("sync.offline")
        : room
          ? t("sync.room", { code: room })
          : t("sync.live");
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label}. ${t("conn.button")}`}
      className="flex h-11 items-center gap-2 rounded-xl border border-input bg-card px-3 text-sm font-semibold hover:bg-surface"
    >
      <span className={cn("size-2.5 shrink-0 rounded-full", ok ? "animate-pulse-dot bg-success" : "bg-warning")} />
      <span className="hidden max-w-44 truncate lg:inline">{label}</span>
      <DevicesIcon weight="duotone" className="size-5 text-primary" />
      <span className="hidden xl:inline">{t("conn.button")}</span>
    </button>
  );
}

export function Header({
  role,
  onRole,
  onConnect,
}: {
  role: Role;
  onRole: (r: Role) => void;
  onConnect: () => void;
}) {
  const { t, lang } = useI18n();
  return (
    <header className="no-print sticky top-0 z-30 bg-card pt-[env(safe-area-inset-top)] shadow-[0_2px_10px_rgba(0,0,0,0.06)]">
      <div className="mx-auto flex h-16 max-w-[1240px] items-center gap-2 px-4 md:px-8">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <LogoGlyph className="size-9 shrink-0" />
          <div className="min-w-0">
            <p className="line-clamp-2 text-[15px] leading-tight font-bold tracking-[-0.01em] md:truncate md:text-lg">{STORE[lang]}</p>
            <p className="hidden truncate text-xs leading-tight text-muted-foreground sm:block">{t("app.tag")}</p>
          </div>
        </div>
        <RoleSwitch role={role} onRole={onRole} className="hidden md:flex" />
        <div className="flex flex-1 items-center justify-end gap-2">
          <SyncButton onClick={onConnect} />
          <LangToggle />
        </div>
      </div>
      <div className="px-4 pb-3 md:hidden">
        <RoleSwitch role={role} onRole={onRole} />
      </div>
    </header>
  );
}
