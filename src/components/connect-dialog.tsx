import { CheckIcon, CopyIcon, DeviceMobileIcon, LinkBreakIcon, LinkIcon, QrCodeIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { useSyncStatus } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { sync } from "@/lib/sync";
import { Button, buttonVariants } from "./ui/button";
import { Modal } from "./ui/modal";

function roomLink(room: string) {
  const u = new URL(location.href);
  u.search = "";
  u.searchParams.set("room", room);
  u.hash = "/godown";
  return u.toString();
}

function Qr({ text }: { text: string }) {
  const { t } = useI18n();
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setFailed(false);
    // QR library is a lazy chunk; if it cannot load (flaky network) say so instead of spinning forever.
    import("qrcode")
      .then(({ default: QR }) =>
        QR.toDataURL(text, { margin: 1, width: 240, color: { dark: "#161616", light: "#ffffff" } }),
      )
      .then((d) => live && setUrl(d))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [text]);
  return (
    <div className="grid size-[200px] place-items-center rounded-2xl border border-border bg-white p-2 text-center">
      {url ? (
        <img src={url} alt="QR" width={184} height={184} data-testid="qr-image" />
      ) : failed ? (
        <span className="px-3 text-sm font-semibold text-muted-foreground">{t("conn.qrFail")}</span>
      ) : (
        <span className="size-6 animate-pulse-dot rounded-full bg-muted" />
      )}
    </div>
  );
}

/**
 * Optional cross-device sync: create a room link, scan it on a phone, phone becomes the Godown screen.
 *
 * Layout is deliberately identical before and after the room exists (same QR box, same code block,
 * same primary-button slot, secondary actions reserve their space), so the button under the user's
 * finger never turns into another one (Disconnect) and a double tap on "Create link" just hits "Copy link".
 * The dialog stays open through the whole flow and shows the QR and the copyable link once the room exists.
 */
export function ConnectDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useI18n();
  const { room, conn } = useSyncStatus();
  const [copied, setCopied] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const link = room ? roomLink(room) : "";

  // Disarm the "tap again to disconnect" state after a few seconds or when the room changes.
  useEffect(() => {
    if (!confirmStop) return;
    const id = setTimeout(() => setConfirmStop(false), 4000);
    return () => clearTimeout(id);
  }, [confirmStop]);
  useEffect(() => {
    if (!room) setConfirmStop(false);
  }, [room]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Clipboard blocked (insecure context / permissions): select the visible link instead.
      document.getElementById("room-link")?.focus();
      (document.getElementById("room-link") as HTMLInputElement | null)?.select();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function create() {
    // Keep focus inside the dialog while its content swaps, so no browser treats it as focus leaving.
    panel.current?.focus();
    sync.startRoom();
  }

  const connLabel =
    conn === "online" ? t("conn.connected") : conn === "offline" ? t("conn.offline") : t("conn.connecting");

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t("conn.title")}
      description={t("conn.body")}
      closeLabel={t("slip.close")}
      keepOnFocusLoss
    >
      <div ref={panel} tabIndex={-1} className="flex flex-col items-center gap-4 pt-1 outline-none">
        {room ? (
          <Qr text={link} />
        ) : (
          <div className="grid size-[200px] place-items-center rounded-2xl border-2 border-dashed border-input text-muted-foreground">
            <QrCodeIcon weight="duotone" className="size-16" />
          </div>
        )}

        <div className="flex min-h-[84px] flex-col items-center justify-center text-center">
          {room ? (
            <>
              <p className="text-sm font-semibold text-muted-foreground">{t("conn.room")}</p>
              <p className="font-mono text-2xl font-extrabold tracking-[0.18em]" data-testid="room-code">
                {room}
              </p>
              <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-body" data-testid="conn-status">
                <span className={`size-2 rounded-full ${conn === "online" ? "bg-success" : "bg-warning"}`} />
                {connLabel}
              </p>
            </>
          ) : (
            <p className="max-w-xs text-sm text-muted-foreground">{t("conn.localOnly")}</p>
          )}
        </div>

        <div className="flex w-full flex-col gap-2">
          {/* One slot, two meanings: Create link, then Copy link. It never moves. */}
          {room ? (
            <Button size="lg" onClick={copy} data-testid="copy-link">
              {copied ? <CheckIcon weight="bold" /> : <CopyIcon weight="bold" />}
              {copied ? t("conn.copied") : t("conn.copy")}
            </Button>
          ) : (
            <Button size="lg" onClick={create} data-testid="create-link">
              <LinkIcon weight="bold" />
              {t("conn.start")}
            </Button>
          )}

          {/* Reserved even before a room exists, so the sheet never changes height. */}
          <div className={room ? "flex flex-col gap-2" : "invisible flex flex-col gap-2"} aria-hidden={!room}>
            <input
              id="room-link"
              readOnly
              tabIndex={room ? 0 : -1}
              value={link || "https://"}
              onFocus={(e) => e.currentTarget.select()}
              aria-label={t("conn.copy")}
              className="h-11 w-full min-w-0 rounded-xl border border-input bg-surface px-3 font-mono text-xs text-body outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            />
            <a
              href={link || undefined}
              tabIndex={room ? 0 : -1}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ size: "lg", variant: "outline" })}
            >
              <DeviceMobileIcon weight="bold" />
              {t("conn.open")}
            </a>
            <Button
              size="lg"
              variant={confirmStop ? "destructive" : "ghost"}
              tabIndex={room ? 0 : -1}
              className={confirmStop ? "" : "text-danger-strong hover:bg-danger-soft"}
              data-testid="disconnect"
              onClick={() => {
                if (!confirmStop) {
                  setConfirmStop(true);
                  return;
                }
                setConfirmStop(false);
                sync.leaveRoom(); // stay in the dialog: it simply returns to "Create link"
              }}
            >
              <LinkBreakIcon weight="bold" />
              {confirmStop ? t("conn.stopConfirm") : t("conn.stop")}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
