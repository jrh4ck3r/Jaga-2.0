import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DocumentSnapshot } from '../../shared/corporateDocuments';
import { renderCorporateDocument } from '../lib/corporateLetterhead';

export function CorporateDocumentPreview({ snapshot, controls = true }: { snapshot: DocumentSnapshot; controls?: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const html = useMemo(() => snapshot.renderedHtml ?? renderCorporateDocument(snapshot), [snapshot]);
  useEffect(() => {
    setReady(false); setError('');
    const handler = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === 'jaga-document-ready') setReady(true);
      if (event.data?.type === 'jaga-document-error') setError('Unable to paginate this document: ' + event.data.error);
    };
    window.addEventListener('message', handler); return () => window.removeEventListener('message', handler);
  }, [html]);
  return <div className="space-y-3">
    {controls && <div className="flex flex-wrap items-center gap-3">
      <button type="button" disabled={!ready} onClick={() => frame.current?.contentWindow?.postMessage('jaga-print', '*')}
        className="rounded-xl bg-[#e5232e] px-5 py-2 text-sm font-bold text-white disabled:opacity-40">{snapshot.status === 'issued' ? 'Print / Save issued unsigned PDF' : 'Print / Save draft PDF'}</button>
      <p className="text-xs text-slate-400">A4 · 100% scale · browser headers/footers off · {snapshot.status === 'issued' ? 'unsigned' : 'draft only'}</p>
    </div>}
    {error && <p role="alert" className="text-red-400">{error}</p>}
    <div className="w-full overflow-x-auto rounded-xl bg-slate-900/40 p-2 border border-white/5">
      <iframe ref={frame} title="Corporate document A4 preview" sandbox="allow-scripts allow-modals allow-same-origin" srcDoc={html}
        className="w-[840px] min-w-[840px] h-[840px] rounded-xl border border-slate-300 bg-white shadow-lg mx-auto block" />
    </div>
  </div>;
}
