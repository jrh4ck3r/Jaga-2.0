export function AdminPagination({offset,total,limit=50,busy,language,onChange,label}: {
  offset:number;total:number;limit?:number;busy:boolean;language:'en'|'bm';onChange:(offset:number)=>void;label:string;
}) {
  return <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-3 text-xs py-3">
    <button type="button" disabled={busy||offset===0} onClick={()=>onChange(Math.max(0,offset-limit))} className="rounded-xl border border-white/20 px-4 py-2 disabled:opacity-40">{language==='bm'?'Sebelumnya':'Previous'}</button>
    <span aria-live="polite">{total ? offset+1 : 0}–{Math.min(offset+limit,total)} / {total}</span>
    <button type="button" disabled={busy||offset+limit>=total} onClick={()=>onChange(offset+limit)} className="rounded-xl border border-white/20 px-4 py-2 disabled:opacity-40">{language==='bm'?'Seterusnya':'Next'}</button>
  </nav>;
}
