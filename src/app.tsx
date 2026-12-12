import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { ConfirmModal } from "@/components/confirm";
import { ConnectDialog } from "@/components/connect-dialog";
import { Header, SyncButton } from "@/components/header";
import { MenuDrawer, Sidebar, type View } from "@/components/sidebar";
import { SummaryStrip } from "@/components/summary";
import { STORE } from "@/lib/config";
import { useBooks, useDemoState, useNow, useRole } from "@/lib/hooks";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { summarize, todaysOrders } from "@/lib/store";
import { sync } from "@/lib/sync";
import { ToastProvider, useToast } from "@/lib/toast";
import { GodownQueue } from "@/screens/godown";
import { Dashboard } from "@/screens/dashboard";
import { GateLog } from "@/screens/log";
import { OfficeOrders } from "@/screens/office";
import { PartiesScreen } from "@/screens/parties";

function Shell() {
  const [role, setRole] = useRole();
  const { t, lang } = useI18n();
  const toast = useToast();
  const state = useDemoState();
  const now = useNow(15_000);
  const [view, setView] = useState<View>("dash");
  const [openParty, setOpenParty] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const books = useBooks();
  const [connect, setConnect] = useState(false);
  const [reset, setReset] = useState(false);

  const orders = todaysOrders(state, now);
  const summary = summarize(orders);
  const isOffice = role === "office";

  // Office-only tabs: switching to Godown shows its queue, and coming back opens the Dashboard.
  useEffect(() => {
    if (role === "godown") setView("dash");
  }, [role]);

  useEffect(() => {
    document.title = `${t(`role.${role}`)} · ${STORE[lang]}`;
  }, [role, lang, t]);

  const counts = {
    orders: orders.filter((o) => o.status !== "dispatched" && o.status !== "cancelled").length,
    // Same rows the log shows: loads that actually left the gate.
    log: orders.filter((o) => o.status === "dispatched").length,
    parties: books.partiesWithDues,
  };
  const title = { dash: t("tab.dash"), orders: t("tab.orders"), log: t("tab.log"), parties: t("tab.parties") }[view];

  const office = (
    <>
      <h1 className="text-xl leading-tight font-semibold md:text-[22px]">{title}</h1>
      {(view === "orders" || view === "log") && <SummaryStrip summary={summary} />}
      <div>
        {view === "dash" && (
          <Dashboard
            now={now}
            onViewParties={() => setView("parties")}
            onOpenParty={(key) => {
              setView("parties");
              setOpenParty(key);
            }}
          />
        )}
        {view === "orders" && <OfficeOrders orders={orders} />}
        {view === "log" && <GateLog orders={orders} />}
        {view === "parties" && <PartiesScreen now={now} open={openParty} onOpen={setOpenParty} />}
      </div>
    </>
  );

  return (
    <div className="flex min-h-dvh flex-col">
      <Header role={role} onRole={setRole} onConnect={() => setConnect(true)} onMenu={isOffice ? () => setMenu(true) : undefined} />
      <div className="flex flex-1">
        {isOffice && <Sidebar view={view} onChange={setView} counts={counts} />}
        <main className="no-print mx-auto w-full min-w-0 max-w-[1240px] flex-1 px-4 pt-4 pb-10 md:px-8 md:pt-6">
          <div className="flex flex-col gap-4 md:gap-5">
            {/* Godown workers always land on the live queue: no menu, no log. */}
            {isOffice ? office : <GodownQueue orders={orders} />}
          </div>
        </main>
      </div>
      {isOffice && <MenuDrawer open={menu} onOpenChange={setMenu} view={view} onChange={setView} counts={counts} onConnect={() => setConnect(true)} />}
      <footer className="no-print border-t border-border bg-card px-3 py-1.5 pb-[calc(6px+env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between md:justify-end md:px-8">
          <SyncButton onClick={() => setConnect(true)} className="h-8 border-transparent bg-transparent px-2 text-[13px] text-muted-foreground hover:text-foreground md:hidden" />
          <button
            type="button"
            onClick={() => setReset(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <ArrowCounterClockwiseIcon weight="bold" className="size-4" />
            {t("foot.reset")}
          </button>
        </div>
      </footer>
      <ConnectDialog open={connect} onOpenChange={setConnect} />
      <ConfirmModal
        open={reset}
        onOpenChange={setReset}
        title={t("reset.title")}
        body={t("reset.body")}
        yes={t("reset.yes")}
        no={t("reset.no")}
        onYes={() => {
          sync.dispatch({ type: "reset", at: Date.now() });
          setView("dash");
          setOpenParty(null);
          toast(t("toast.reset"));
        }}
      />
    </div>
  );
}

export function App() {
  const [role] = useRole();
  return (
    <I18nProvider role={role}>
      <ToastProvider>
        <Shell />
      </ToastProvider>
    </I18nProvider>
  );
}
