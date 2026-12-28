import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

type DialogOptions = { danger?: boolean };
type DialogKind = 'confirm' | 'alert' | 'prompt';
type DialogState = {
  kind: DialogKind;
  message: string;
  danger?: boolean;
  initialValue?: string;
  resolve: (value: boolean | string | null) => void;
};
type DialogContextValue = {
  askConfirm: (message: string, options?: DialogOptions) => Promise<boolean>;
  showAlert: (message: string) => Promise<void>;
  askPrompt: (message: string, initialValue?: string) => Promise<string | null>;
};

const DialogContext = createContext<DialogContextValue | null>(null);

export const DialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [promptValue, setPromptValue] = useState('');
  const lockedRef = useRef(false);
  const dialogRef = useRef<DialogState | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const openDialog = useCallback((request: Omit<DialogState, 'resolve'>) => {
    if (lockedRef.current) return null;
    lockedRef.current = true;
    return new Promise<boolean | string | null>((resolve) => {
      const next = { ...request, resolve };
      dialogRef.current = next;
      setDialog(next);
    });
  }, []);

  const askConfirm = useCallback(async (message: string, options: DialogOptions = {}) => {
    const result = await openDialog({ kind: 'confirm', message, danger: options.danger });
    return result === true;
  }, [openDialog]);

  const showAlert = useCallback(async (message: string) => {
    await openDialog({ kind: 'alert', message });
  }, [openDialog]);

  const askPrompt = useCallback(async (message: string, initialValue = '') => {
    const result = await openDialog({ kind: 'prompt', message, initialValue });
    return typeof result === 'string' ? result : null;
  }, [openDialog]);

  const finish = (value: boolean | string | null) => {
    const current = dialogRef.current;
    if (!current) return;
    dialogRef.current = null;
    setDialog(null);
    current.resolve(value);
  };

  useEffect(() => {
    if (!dialog) {
      lockedRef.current = false;
      return;
    }
    setPromptValue(dialog.kind === 'prompt' ? dialog.initialValue || '' : '');
    if (dialog.kind === 'prompt') inputRef.current?.focus();
  }, [dialog]);

  const isAlert = dialog?.kind === 'alert';
  const isPrompt = dialog?.kind === 'prompt';

  return (
    <DialogContext.Provider value={{ askConfirm, showAlert, askPrompt }}>
      {children}
      {dialog && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center overflow-y-auto bg-slate-950/55 p-4 backdrop-blur-[2px]" onKeyDown={(event) => {
          if (event.key === 'Escape') finish(isPrompt ? null : false);
        }}>
          <section
            role={isAlert ? 'alertdialog' : 'dialog'}
            aria-modal="true"
            aria-labelledby="simpatik-dialog-title"
            aria-describedby="simpatik-dialog-message"
            className="my-auto w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-black/5"
          >
            <div className="border-b border-emerald-100 bg-gradient-to-r from-[#F0FAF4] to-white px-5 py-4 sm:px-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#087F49] text-sm font-black text-white shadow-sm">S</span>
                <div>
                  <h2 id="simpatik-dialog-title" className="text-base font-black tracking-wide text-[#075B38]">SIMPATIK</h2>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-500">{isAlert ? 'Informasi' : isPrompt ? 'Masukkan informasi' : 'Konfirmasi tindakan'}</p>
                </div>
              </div>
            </div>
            <div className="px-5 py-5 sm:px-6 sm:py-6">
              <p id="simpatik-dialog-message" className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{dialog.message}</p>
              {isPrompt && (
                <input
                  ref={inputRef}
                  autoFocus
                  value={promptValue}
                  onChange={(event) => setPromptValue(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') finish(promptValue);
                  }}
                  className="mt-4 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-800 outline-none transition focus:border-[#087F49] focus:ring-4 focus:ring-emerald-100"
                />
              )}
              <div className={`mt-6 flex flex-col-reverse gap-2 ${isAlert ? '' : 'sm:flex-row sm:justify-end'}`}>
                {!isAlert && (
                  <button
                    type="button"
                    onClick={() => finish(isPrompt ? null : false)}
                    className="min-h-11 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-slate-100 sm:min-w-28"
                  >
                    Batal
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => finish(isPrompt ? promptValue : isAlert ? true : true)}
                  className={`min-h-11 rounded-xl px-5 py-3 text-sm font-bold text-white shadow-sm transition focus:outline-none focus:ring-4 sm:min-w-28 ${dialog.danger ? 'bg-rose-600 hover:bg-rose-700 focus:ring-rose-100' : 'bg-[#087F49] hover:bg-[#06663B] focus:ring-emerald-100'}`}
                >
                  Oke
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </DialogContext.Provider>
  );
};

export const useDialog = (): DialogContextValue => {
  const context = useContext(DialogContext);
  if (!context) throw new Error('useDialog harus digunakan di dalam DialogProvider.');
  return context;
};
