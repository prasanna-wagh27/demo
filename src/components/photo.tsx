import { ImageIcon, XIcon } from "@phosphor-icons/react";
import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Neat clickable thumbnail of the dispatch photo proof; opens a lightbox. Shows a quiet dash when none. */
export function PhotoThumb({
  src,
  title,
  className,
}: {
  src: string | undefined;
  /** Shown in the lightbox, e.g. "GD-104 · MH-13-AB-4521". */
  title: string;
  className?: string;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  if (!src) {
    return (
      <span
        className={cn("grid size-12 shrink-0 place-items-center rounded-lg border border-dashed border-input text-muted-foreground/60", className)}
        title={t("photo.none")}
      >
        <ImageIcon className="size-5" />
      </span>
    );
  }
  return (
    <>
      <button
        type="button"
        data-testid="photo-thumb"
        onClick={() => setOpen(true)}
        aria-label={`${t("photo.view")}: ${title}`}
        className={cn(
          "group relative size-12 shrink-0 overflow-hidden rounded-lg border border-input bg-muted outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
          className,
        )}
      >
        <img src={src} alt="" className="size-full object-cover transition-transform group-hover:scale-105" />
      </button>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="animate-fade-in fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4">
            <Dialog.Content
              data-testid="lightbox"
              className="animate-pop-in relative flex max-h-[90vh] supports-[height:1dvh]:max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-card shadow-xl outline-none"
            >
              <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                <Dialog.Title className="min-w-0 truncate text-[15px] font-bold">
                  {t("photo.title")} · {title}
                </Dialog.Title>
                <Dialog.Description className="sr-only">{t("photo.title")}</Dialog.Description>
                <Dialog.Close
                  aria-label={t("photo.close")}
                  className="grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted"
                >
                  <XIcon weight="bold" className="size-5" />
                </Dialog.Close>
              </div>
              <div className="min-h-0 flex-1 overflow-auto bg-ink">
                <img src={src} alt={`${t("photo.title")} ${title}`} className="mx-auto block max-h-[75dvh] w-full object-contain" />
              </div>
            </Dialog.Content>
          </Dialog.Overlay>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
