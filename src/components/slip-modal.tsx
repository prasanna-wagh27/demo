import { CheckCircleIcon, PrinterIcon, WarningIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { STORE } from "@/lib/config";
import { useDemoState } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { sync } from "@/lib/sync";
import { useToast } from "@/lib/toast";
import { Slip } from "./slip";
import { Button } from "./ui/button";
import { Modal } from "./ui/modal";

/**
 * Printable Dispatch Slip modal. Preview is on screen; a separate `.print-sheet` copy is what
 * `window.print()` actually outputs (everything else is hidden by the print CSS).
 */
export function SlipModal({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const state = useDemoState();
  const order = state.orders.find((o) => o.id === orderId);
  // Freeze what is on the paper at the moment the modal opens: print time and copy number.
  const opened = useRef({ at: Date.now(), copy: (order?.printCount ?? 0) + 1 });
  const [done, setDone] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  const printable = order && (order.status === "pending" || order.status === "printed");
  const shownCopy = done ? opened.current.copy : (order?.printCount ?? 0) + 1;
  if (!done) opened.current.copy = shownCopy;

  async function printNow() {
    if (!order || !printable) return;
    try {
      await document.fonts.load('700 12px "Noto Sans Devanagari"', "मराठी");
      await document.fonts.load('400 12px "Noto Sans Devanagari"', "मराठी");
    } catch {
      /* fonts API unavailable: print anyway */
    }
    window.print();
    sync.dispatch({ type: "print", id: order.id, at: Date.now() });
    toast(t("toast.printed", { no: order.no }));
    setDone(true);
    closeTimer.current = setTimeout(onClose, 1600);
  }

  return (
    <>
      <Modal
        open
        onOpenChange={(o) => !o && onClose()}
        title={t("slip.modalTitle")}
        closeLabel={t("slip.close")}
        className="max-w-[26rem]"
        footer={
          order && printable ? (
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button
                variant="outline"
                size="xl"
                className="sm:flex-1"
                onClick={(e) => {
                  // Keep this tap from reaching anything underneath (e.g. Material Out on the card).
                  e.stopPropagation();
                  e.preventDefault();
                  onClose();
                }}
              >
                {t("slip.close")}
              </Button>
              <Button size="xl" className="sm:flex-[1.6]" onClick={printNow} disabled={done} data-testid="print-now">
                <PrinterIcon weight="fill" className="size-5" />
                {t("slip.printNow")}
              </Button>
            </div>
          ) : undefined
        }
      >
        {order && printable ? (
          <div className="flex flex-col gap-4">
            <div className="grid place-items-center overflow-x-auto rounded-2xl bg-muted p-3 sm:p-4">
              <div className="shadow-[0_2px_12px_rgba(0,0,0,0.18)]">
                <Slip order={order} store={STORE} lang={lang} printedAt={opened.current.at} copyNo={opened.current.copy} />
              </div>
            </div>
            {done && (
              <p
                role="status"
                className="flex items-center justify-center gap-2 rounded-xl bg-success-soft py-3 text-base font-bold text-success-strong"
              >
                <CheckCircleIcon weight="fill" className="size-5" />
                {t("slip.done")}
              </p>
            )}
          </div>
        ) : (
          <p className="flex items-center gap-2 rounded-xl bg-warning-soft p-4 font-semibold text-warning-strong">
            <WarningIcon weight="fill" className="size-5 shrink-0" />
            {t("slip.unavailable")}
          </p>
        )}
      </Modal>
      {order &&
        createPortal(
          <div className="print-sheet" aria-hidden="true">
            <Slip order={order} store={STORE} lang={lang} printedAt={opened.current.at} copyNo={opened.current.copy} />
          </div>,
          document.body,
        )}
    </>
  );
}
