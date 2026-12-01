/** Merge only source-identical operations, preserving separate operations in a bulletin. */
export type ArchiveIdentity={date:string;description:string};
export function historyKey(row:ArchiveIdentity,source:string):string{
 return [source,row.date,row.description.normalize("NFC").replace(/\s+/g," ").trim()].join("|");
}
export function mergeMovementHistory<T extends ArchiveIdentity>(recent:readonly T[],saved:readonly T[],identity:(row:T)=>string):T[]{
 const seen=new Set<string>();
 return [...recent,...saved].filter(row=>{const key=identity(row);if(seen.has(key))return false;seen.add(key);return true;}).sort((a,b)=>b.date.localeCompare(a.date));
}
