/** Raw official LMP roster capture validation, independent of presentation. */
export type LmpCaptureRecord={date:string;description:string};
export function parseLmpCaptureRecords(payload:unknown):LmpCaptureRecord[]|null{
 const items=(payload as {response?:{movements?:unknown}}|null)?.response?.movements;
 if(!Array.isArray(items)||!items.length)return null;
 const result:LmpCaptureRecord[]=[];
 for(const item of items){
  const date=typeof item?.transactionDate==="string"?item.transactionDate.trim():"";
  const description=typeof item?.description==="string"?item.description.trim():"";
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!description)return null;
  const parsed=new Date(date+"T12:00:00Z");
  if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date)return null;
  result.push({date,description});
 }
 return result;
}
