import { ClipboardTextIcon, SquaresFourIcon, TruckIcon, UsersThreeIcon } from "@phosphor-icons/react";
import * as Dialog from "@radix-ui/react-dialog";
import { XIcon } from "@phosphor-icons/react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { SyncButton } from "./header";
import { LogoGlyph } from "./logo";
import { STORE } from "@/lib/config";

export type View = "dash" | "orders" | "log" | "parties";

const ITEMS: { id: View; key: "tab.dash" | "tab.orders" | "tab.log" | "tab.parties"; Icon: typeof SquaresFourIcon }[] = [
  { id: "dash", key: "tab.dash", Icon: SquaresFourIcon },
  { id: "orders", key: "tab.orders", Icon: ClipboardTextIcon },
  { id: "log", key: "tab.log", Icon: TruckIcon },
  { id: "parties", key: "tab.parties", Icon: UsersThreeIcon },
];

/** The office menu. `counts` are small badges: open orders, dispatched loads, parties with dues. */
export function NavList({ view, onChange, counts }: { view: View; onChange: (v: View) => void; counts: Partial<Record<View, number>> }) {
  const { t } = useI18n();
  return (
    <nav aria-label={t("nav.menu")} className="flex flex-col gap-1">
      {ITEMS.map(({ id, key, Icon }) => {
        const active = id === view;
        const n = counts[id];
        return (
          <button
            key={id}
            type="button"
            data-testid={`nav-${id}`}
            aria-current={active ? "page" : undefined}
            onClick={() => onChange(id)}
            className={cn(
              "flex h-10 items-center gap-3 rounded-lg px-3 text-left text-[15px] font-semibold transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
              active ? "bg-primary-soft text-primary-strong" : "text-body hover:bg-muted",
            )}
          >
            <Icon weight={active ? "fill" : "regular"} className={cn("size-5 shrink-0", active && "text-primary")} />
            <span className="min-w-0 flex-1 truncate">{t(key)}</span>
            {n !== undefined && n > 0 && (
              <span className={cn("tnum rounded-full px-2 text-xs leading-5 font-semibold", active ? "bg-card text-primary-strong" : "bg-muted text-body")}>{n}</span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

/** Desktop and tablet: a fixed column under the header. */
export function Sidebar(props: Parameters<typeof NavList>[0]) {
  return (
    <aside className="no-print sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-56 shrink-0 overflow-y-auto border-r border-border bg-card p-3 md:block">
      <NavList {...props} />
    </aside>
  );
}

/** Phone: the same menu as a drawer from the left, opened by the hamburger button in the header. */
export function MenuDrawer({ open, onOpenChange, onConnect, ...nav }: Parameters<typeof NavList>[0] & { open: boolean; onOpenChange: (o: boolean) => void; onConnect: () => void }) {
  const { t, lang } = useI18n();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="animate-fade-in no-print fixed inset-0 z-50 bg-black/45 md:hidden">
          <Dialog.Content className="animate-drawer-in fixed inset-y-0 left-0 flex w-[min(20rem,85vw)] flex-col bg-card p-3 pt-[calc(12px+env(safe-area-inset-top))] shadow-xl outline-none">
            <div className="mb-2 flex items-center gap-2.5 px-1.5">
              <LogoGlyph className="size-9 shrink-0" />
              <Dialog.Title className="min-w-0 flex-1 text-[15px] leading-tight font-semibold">{STORE[lang]}</Dialog.Title>
              <Dialog.Close aria-label={t("par.close")} className="grid size-10 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted">
                <XIcon weight="bold" className="size-5" />
              </Dialog.Close>
            </div>
            <Dialog.Description className="sr-only">{t("nav.menu")}</Dialog.Description>
            <NavList
              {...nav}
              onChange={(v) => {
                nav.onChange(v);
                onOpenChange(false);
              }}
            />
            <div className="mt-auto border-t border-border pt-3">
              <SyncButton
                className="w-full"
                onClick={() => {
                  onOpenChange(false);
                  onConnect();
                }}
              />
            </div>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
