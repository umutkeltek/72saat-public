import { useState, useRef, useEffect } from 'react';
import type { ProvenanceRef } from '@72saat/contracts';

interface Props {
  refItem: ProvenanceRef;
  index: number;
}

export default function SourceRefPopover({ refItem, index }: Props): JSX.Element {
  const [open, setOpen] = useState(false);
  const popRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent): void => {
      if (!popRef.current) return;
      if (!popRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const anchor = refItem.section
    ? `#${refItem.section}`
    : refItem.page !== undefined
      ? `p.${refItem.page}`
      : refItem.line_range
        ? `L${refItem.line_range[0]}–${refItem.line_range[1]}`
        : '';

  return (
    <div className="relative inline-block" ref={popRef}>
      <button
        type="button"
        className="pill text-xs underline decoration-dotted"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
      >
        [{index + 1}] {refItem.claim.length > 42 ? refItem.claim.slice(0, 40) + '…' : refItem.claim}
      </button>
      {open && (
        <div
          role="dialog"
          className="absolute z-20 mt-2 w-72 rounded-lg bg-slate-900 border border-white/20 p-3 shadow-xl text-sm left-0"
        >
          <p className="font-semibold mb-1">{refItem.claim}</p>
          <a
            href={refItem.source_url}
            target="_blank"
            rel="noreferrer noopener"
            className="text-blue-300 underline break-all"
          >
            {refItem.source_url}
          </a>
          {anchor && <p className="text-white/70 mt-1 text-xs">{anchor}</p>}
          {refItem.language && (
            <p className="text-white/50 mt-1 text-xs">lang: {refItem.language}</p>
          )}
        </div>
      )}
    </div>
  );
}
