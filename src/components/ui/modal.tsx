import { XIcon } from "@phosphor-icons/react";
import * as Dialog from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Centred dialog on every screen size. The overlay is the centring flex box (`fixed inset-0 flex
 * items-center justify-center p-4`) and the panel scrolls inside `max-h-[90vh]` (dvh where supported,
 * so phone browser toolbars never push it off-screen). The header and the optional `footer` stick to
 * the panel edges, so the close button and the action buttons stay visible however long the body is.
 */
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  closeLabel,
  className,
  footer,
  keepOnFocusLoss = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  closeLabel: string;
  className?: string;
  /** Primary actions: pinned to the bottom of the panel. */
  footer?: ReactNode;
  /** Don't close when focus moves outside (e.g. content swapping under the finger). Esc / X / backdrop still close. */
  keepOnFocusLoss?: boolean;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <Dialog.Content
            onFocusOutside={keepOnFocusLoss ? (e) => e.preventDefault() : undefined}
            className={cn(
              "animate-pop-in relative max-h-[90vh] supports-[height:1dvh]:max-h-[90dvh] w-full max-w-[30rem] overflow-y-auto overscroll-contain rounded-3xl bg-card shadow-xl outline-none",
              className,
            )}
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 bg-card px-5 pt-5 pb-3">
              <div className="min-w-0">
                <Dialog.Title className="text-xl leading-tight font-bold tracking-[-0.01em]">{title}</Dialog.Title>
                {description ? (
                  <Dialog.Description className="mt-1 text-[15px] text-muted-foreground">{description}</Dialog.Description>
                ) : (
                  <Dialog.Description className="sr-only">{title}</Dialog.Description>
                )}
              </div>
              <Dialog.Close
                aria-label={closeLabel}
                className="grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted"
              >
                <XIcon weight="bold" className="size-5" />
              </Dialog.Close>
            </div>
            <div className={cn("px-5", footer ? "pb-3" : "pb-5")}>{children}</div>
            {footer && (
              <div className="sticky bottom-0 z-10 border-t border-border bg-card px-5 pt-3 pb-5">{footer}</div>
            )}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
