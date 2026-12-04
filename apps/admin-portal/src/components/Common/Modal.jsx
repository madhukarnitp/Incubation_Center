"use client";

import { useEffect, useId } from "react";
import { createPortal } from "react-dom";
import { X } from '@/components/icons';

export default function Modal({ isOpen, title, onClose, children, maxWidth = "max-w-2xl" }) {
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center px-3 py-6 overflow-y-auto"
      style={{ zIndex: 9999 }}
    >
      <div
        className="fixed inset-0 agy-backdrop-in"
        style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}
        onClick={onClose}
      />
      <div
        className={`relative w-full ${maxWidth} max-h-[90vh] overflow-y-auto my-auto rounded-xl border border-[#E2E8F0] p-5 text-[#0F172A] shadow-2xl sm:p-6 agy-modal-in`}
        style={{ backgroundColor: '#ffffff', zIndex: 1 }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-4 border-b border-[#E2E8F0] pb-3">
          <h2 id={titleId} className="text-base font-bold text-[#0F172A]">
            {title}
          </h2>

          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md border border-slate-200 bg-slate-50 p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        {children}
      </div>
    </div>,
    document.body
  );
}