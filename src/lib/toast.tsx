import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from "react";

interface ToastItem {
  id: number;
  message: string;
  action?: { label: string; run: () => void };
}

const Ctx = createContext<(message: string, action?: ToastItem["action"]) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(1);
  const dismiss = useCallback((id: number) => setItems((l) => l.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (message: string, action?: ToastItem["action"]) => {
      const id = next.current++;
      setItems([{ id, message, action }]); // one at a time: a pile of toasts only covers the work
      setTimeout(() => dismiss(id), action ? 6000 : 3500);
    },
    [dismiss],
  );
  return (
    <Ctx.Provider value={push}>
      {children}
      <div
        aria-live="polite"
        className="no-print pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 px-4 pb-[calc(12px+env(safe-area-inset-bottom))]"
      >
        {items.map((it) => (
          <div
            key={it.id}
            className="animate-toast-in pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-lg bg-ink py-2.5 pr-2.5 pl-3.5 text-sm font-medium text-white shadow-lg"
          >
            <span className="min-w-0 flex-1">{it.message}</span>
            {it.action && (
              <button
                type="button"
                onClick={() => {
                  it.action?.run();
                  dismiss(it.id);
                }}
                className="h-8 shrink-0 rounded-md bg-white/15 px-3 text-[13px] font-semibold text-white hover:bg-white/25"
              >
                {it.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
