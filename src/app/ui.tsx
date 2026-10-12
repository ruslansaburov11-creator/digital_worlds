import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

// Shared pieces of the original Habit Flow chrome: toast container and modal overlay.
interface ToastApi { toast(message: string, isError?: boolean): void }
const ToastContext = createContext<ToastApi>({ toast: () => {} });
export const useToast = () => useContext(ToastContext).toast;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Array<{ id: number; message: string; error: boolean }>>([]);
  const seq = useRef(0);
  const recent = useRef<Record<string, number>>({});
  const toast = useCallback((message: string, isError = false) => {
    // one problem = one message: the same text again within a few seconds is not shown a second time
    const now = Date.now();
    if (recent.current[message] && now - recent.current[message] < 4000) return;
    recent.current[message] = now;
    const id = ++seq.current;
    setItems((l) => [...l, { id, message, error: isError }]);
    setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), isError ? 6000 : 3200);
  }, []);
  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="toast-container" role="status" aria-live="polite">
        {items.map((t) => <div key={t.id} className={`toast${t.error ? " toast-error" : ""}`}>{t.message}</div>)}
      </div>
    </ToastContext.Provider>
  );
}

/** the original .modal-overlay > .modal; closes on backdrop click and Escape */
export function Modal({ title, wide, onClose, children, actions }: { title?: ReactNode; wide?: boolean; onClose(): void; children?: ReactNode; actions?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal${wide ? " modal-wide" : ""}`} role="dialog" aria-modal="true">
        {title && <div className="modal-title">{title}</div>}
        {children}
        {actions && <div className="modal-actions">{actions}</div>}
      </div>
    </div>
  );
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="skeleton-loader">
      <div className="skeleton-row"><div className="skeleton-block" style={{ flex: 1, height: 150 }} /></div>
      {Array.from({ length: rows - 1 }, (_, i) => <div key={i} className="skeleton-block" style={{ height: i ? 340 : 250, marginTop: 16 }} />)}
    </div>
  );
}
