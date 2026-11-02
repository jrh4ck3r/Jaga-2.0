/** Presentation labels only; API and PostgreSQL state identifiers remain stable. */
const states:Record<string,[string,string]>={draft:['Draft','Draf'],review:['In review','Dalam semakan'],issued:['Issued','Dimuktamadkan'],sent:['Sent','Dihantar'],accepted:['Accepted','Diterima'],rejected:['Rejected','Ditolak'],expired:['Expired','Luput'],superseded:['Superseded','Diganti'],voided:['Voided','Dibatalkan']};
export const documentStateLabel=(state:string,language:'en'|'bm')=>states[state]?.[language==='bm'?1:0] || state;
export const paymentStateLabel=(state:string,language:'en'|'bm')=>({unpaid:['Unpaid','Belum dibayar'],partially_paid:['Partially paid','Bayaran sebahagian'],paid:['Paid','Dibayar penuh']} as Record<string,string[]>)[state]?.[language==='bm'?1:0] || state;
