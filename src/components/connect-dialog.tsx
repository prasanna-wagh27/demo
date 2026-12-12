import { CheckIcon, CopyIcon, DeviceMobileIcon, LinkBreakIcon, LinkIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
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
  const [url, setUrl] = useState("");
  useEffect(() => {
    let live = true;
    void import("qrcode").then(({ default: QR }) =>
      QR.toDataURL(text, { margin: 1, width: 240, color: { dark: "#161616", light: "#ffffff" } }).then((d) => {
        if (live) setUrl(d);
      }),
    );
    return () => {
      live = false;
    };
  }, [text]);
  return (
    <div className="grid size-[200px] place-items-center rounded-2xl border border-border bg-white p-2">
      {url ? <img src={url} alt="QR" width={184} height={184} /> : <span className="size-6 animate-pulse-dot rounded-full bg-muted" />}
    </div>
  );
}

/** Optional cross-device sync: create a room link, scan it on a phone, phone becomes the Godown screen. */
export function ConnectDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useI18n();
  const { room, conn } = useSyncStatus();
  const [copied, setCopied] = useState(false);
  const link = room ? roomLink(room) : "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt(t("conn.copy"), link);
    }
  }

  const connLabel =
    conn === "online" ? t("conn.connected") : conn === "offline" ? t("conn.offline") : t("conn.connecting");

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t("conn.title")}
      description={room ? t("conn.body") : t("conn.localOnly")}
      closeLabel={t("slip.close")}
    >
      {room ? (
        <div className="flex flex-col items-center gap-4 pt-2">
          <Qr text={link} />
          <div className="text-center">
            <p className="text-sm font-semibold text-muted-foreground">{t("conn.room")}</p>
            <p className="font-mono text-2xl font-extrabold tracking-[0.18em]" data-testid="room-code">
              {room}
            </p>
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-body">
              <span className={`size-2 rounded-full ${conn === "online" ? "bg-success" : "bg-warning"}`} />
              {connLabel}
            </p>
          </div>
          <div className="flex w-full flex-col gap-2">
            <Button size="lg" onClick={copy}>
              {copied ? <CheckIcon weight="bold" /> : <CopyIcon weight="bold" />}
              {copied ? t("conn.copied") : t("conn.copy")}
            </Button>
            <a
              href={link}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ size: "lg", variant: "outline" })}
            >
              <DeviceMobileIcon weight="bold" />
              {t("conn.open")}
            </a>
            <Button
              size="lg"
              variant="ghost"
              className="text-danger-strong hover:bg-danger-soft"
              onClick={() => {
                sync.leaveRoom();
                onOpenChange(false);
              }}
            >
              <LinkBreakIcon weight="bold" />
              {t("conn.stop")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="pt-3">
          <Button size="xl" className="w-full" onClick={() => sync.startRoom()}>
            <LinkIcon weight="bold" className="size-5" />
            {t("conn.start")}
          </Button>
        </div>
      )}
    </Modal>
  );
}
