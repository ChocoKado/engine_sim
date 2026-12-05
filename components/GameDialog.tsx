"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

export function GameDialog({ title, onClose, children }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (!element.open) element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog ref={dialog} className="game-dialog" aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <div className="game-dialog-heading">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="mode-button" aria-label="關閉視窗" onClick={onClose}>關閉 ×</button>
      </div>
      <div className="game-dialog-content">{children}</div>
    </dialog>
  );
}
