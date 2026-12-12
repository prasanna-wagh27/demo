import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { ConfirmModal } from "@/components/confirm";
import { ConnectDialog } from "@/components/connect-dialog";
import { Header } from "@/components/header";
import { SummaryStrip, Tabs } from "@/components/summary";
import { STORE } from "@/lib/config";
import { useDemoState, useNow, useRole } from "@/lib/hooks";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { summarize, todaysOrders } from "@/lib/store";
import { sync } from "@/lib/sync";
import { ToastProvider, useToast } from "@/lib/toast";
import { GodownQueue } from "@/screens/godown";
import { GateLog } from "@/screens/log";
import { OfficeOrders } from "@/screens/office";

type View = "orders" | "log";

function Shell() {
  const [role, setRole] = useRole();
  const { t, lang } = useI18n();
  const toast = useToast();
  const state = useDemoState();
  const now = useNow(15_000);
  const [view, setView] = useState<View>("orders");
  const [connect, setConnect] = useState(false);
  const [reset, setReset] = useState(false);

  const orders = todaysOrders(state, now);
  const summary = summarize(orders);
  const isOffice = role === "office";

  // The Gate-Out Log is office-only: switching to Godown always returns to the queue.
  useEffect(() => {
    if (role === "godown") setView("orders");
  }, [role]);

  useEffect(() => {
    document.title = `${t(`role.${role}`)} · ${STORE[lang]}`;
  }, [role, lang, t]);

  return (
    <div className="flex min-h-dvh flex-col">
      <Header role={role} onRole={setRole} onConnect={() => setConnect(true)} />
      <main className="no-print mx-auto w-full max-w-[1240px] flex-1 px-4 pt-4 pb-10 md:px-8 md:pt-6">
        <div className="flex flex-col gap-4 md:gap-5">
          {isOffice ? (
            <>
              <SummaryStrip summary={summary} />
              <Tabs
                value={view}
                onChange={setView}
                items={[
                  { id: "orders", label: t("tab.orders"), count: orders.filter((o) => o.status !== "dispatched" && o.status !== "cancelled").length },
                  // Same rows the log shows: loads that actually left the gate.
                  { id: "log", label: t("tab.log"), count: orders.filter((o) => o.status === "dispatched").length },
                ]}
              />
              <div className="pt-1">{view === "log" ? <GateLog orders={orders} /> : <OfficeOrders orders={orders} />}</div>
            </>
          ) : (
            // Godown workers always land on the live queue: no tabs, no log.
            <GodownQueue orders={orders} />
          )}
        </div>
      </main>
      <footer className="no-print border-t border-border bg-card px-4 py-4 pb-[calc(16px+env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-3 md:px-8">
          <p className="text-sm text-muted-foreground">{t("foot.note")}</p>
          <button
            type="button"
            onClick={() => setReset(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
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
          setView("orders");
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
