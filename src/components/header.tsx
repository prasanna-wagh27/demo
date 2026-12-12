import { BuildingsIcon, DevicesIcon, ListIcon, WarehouseIcon } from "@phosphor-icons/react";
import { STORE } from "@/lib/config";
import { type Role, useSyncStatus } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { LogoGlyph } from "./logo";

/** Office / Godown. Icons only on phones so the header stays one row; labels from `sm` up. */
function RoleSwitch({ role, onRole }: { role: Role; onRole: (r: Role) => void }) {
  const { t } = useI18n();
  const items: { id: Role; Icon: typeof BuildingsIcon }[] = [
    { id: "office", Icon: BuildingsIcon },
    { id: "godown", Icon: WarehouseIcon },
  ];
  return (
    <div role="group" aria-label={t("role.switch")} className="flex shrink-0 gap-0.5 rounded-lg bg-muted p-0.5">
      {items.map(({ id, Icon }) => {
        const active = role === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            aria-label={t(`role.${id}`)}
            onClick={() => onRole(id)}
            className={cn(
              "flex h-9 items-center justify-center gap-1.5 rounded-md px-2.5 text-sm font-semibold transition-colors sm:px-3.5",
              active ? "bg-card text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.1)]" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon weight={active ? "fill" : "regular"} className={cn("size-[18px]", active && "text-primary")} />
            <span className="hidden sm:inline">{t(`role.${id}`)}</span>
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
    <div role="group" aria-label={t("lang.label")} className="flex shrink-0 gap-0.5 rounded-lg bg-muted p-0.5">
      {opts.map((o) => (
        <button
          key={o.id}
          type="button"
          lang={o.id}
          aria-pressed={lang === o.id}
          onClick={() => setLang(o.id)}
          className={cn(
            "h-9 min-w-9 rounded-md px-2.5 text-sm font-semibold transition-colors",
            lang === o.id ? "bg-ink text-white" : "text-body hover:bg-card",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Connection status + "Connect phone". `compact` drops the label; the status dot stays. */
export function SyncButton({ onClick, className }: { onClick: () => void; className?: string }) {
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
      title={label}
      className={cn("flex h-9 items-center gap-2 rounded-lg border border-input bg-card px-3 text-sm font-medium whitespace-nowrap hover:bg-surface", className)}
    >
      <span data-testid="sync-dot" className={cn("size-2 shrink-0 rounded-full", ok ? "animate-pulse-dot bg-success" : "bg-warning")} />
      <DevicesIcon weight="regular" className="size-[18px] text-body" />
      {t("conn.button")}
    </button>
  );
}

export function Header({
  role,
  onRole,
  onConnect,
  onMenu,
}: {
  role: Role;
  onRole: (r: Role) => void;
  onConnect: () => void;
  /** Office on phones only: opens the navigation drawer. */
  onMenu?: (() => void) | undefined;
}) {
  const { lang, t } = useI18n();
  return (
    <header className="no-print sticky top-0 z-30 border-b border-border bg-card pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 max-w-[1240px] items-center gap-2 px-3 md:px-8">
        {onMenu && (
          <button
            type="button"
            data-testid="menu-button"
            onClick={onMenu}
            aria-label={t("nav.menu")}
            className="-ml-1 grid size-10 shrink-0 place-items-center rounded-lg text-foreground hover:bg-muted md:hidden"
          >
            <ListIcon weight="bold" className="size-6" />
          </button>
        )}
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <LogoGlyph className="size-8 shrink-0" />
          <p className="line-clamp-2 min-w-0 text-[13px] leading-tight font-semibold sm:text-[15px] md:truncate">{STORE[lang]}</p>
        </div>
        <RoleSwitch role={role} onRole={onRole} />
        <SyncButton onClick={onConnect} className="hidden md:flex" />
        <LangToggle />
      </div>
    </header>
  );
}
