// Display projection only: do not write these derived cards to the history archive.
export type League="MLB"|"LMB"|"LMP";
export type PersonRow={name:string;role:string;action:string;group:"Jugadores"|"Cuerpo técnico"};
export type StaffIdentity={name:string;role:string;action:string;source:"announcement"|"register";official:boolean};
export type CardData={key:string;league:League;club:string;date:string;label:string;title?:string|null;description:string;player?:string|null;people?:PersonRow[];partial?:boolean;officialRegister?:boolean;transferRows?:PersonRow[];links:{url:string;text:string}[];transfer?:{direction?:"in"|"out"|"received"|"sent";otherClub?:string|null;heading:string;exchange?:boolean};staff?:StaffIdentity;registrationDate?:string};
const norm=(s:string)=>s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const words=(s:string)=>norm(s).split(" ").filter(Boolean);
const unique=(xs:string[])=>[...new Set(xs.filter(Boolean))];
export const listNames=(xs:string[])=>xs.length<2?(xs[0]??""):xs.slice(0,-1).join(", ")+" y "+xs.at(-1);
export const shortNames=(xs:string[])=>xs.length>3?xs.slice(0,3).join(", ")+" y "+(xs.length-3)+" más":listNames(xs);
export function staffRole(text:string):string{
 const n=norm(text);
 const specific=n.match(/\b(?:coach|entrenador) de (?:primera base|tercera base|bateo|pitcheo|bullpen|banca)\b/)?.[0];
 if(specific)return specific.replace(/^entrenador/,"coach");
 const roles=unique((n.match(/\b(?:manager|coach|entrenador|entrenadores|trainer|traductor|sabermetrico|batboy|clubby)\b/g)??[]).map(x=>/^entrenador/.test(x)?"coach":x));
 return roles.length===1?roles[0]:"";
}
export function staffAction(text:string):string{
 const n=norm(text);
 if(/\b(?:baja|despidio|destitu|renuncia|salida|cesa)/.test(n))return "departure";
 if(/\binterin/.test(n))return "interim";
 if(/\b(?:ratific|continuidad)/.test(n))return "ratification";
 if(/\b(?:alta|nombr|nuevo|design|incorpor|present|regreso)/.test(n))return "appointment";
 return "";
}
export function verifiedStaffAction(kind:string):string{
 if(["appointment","replacement","coach-addition"].includes(kind))return "appointment";
 if(["departure","dismissal","resignation","coach-departure"].includes(kind))return "departure";
 return kind;
}
export function sameStaffName(a:string,b:string):boolean{
 const x=words(a),y=words(b);if(x.length<2||y.length<2)return false;
 if(x.join(" ")===y.join(" "))return true;
 const [s,l]=x.length<=y.length?[x,y]:[y,x];
 if(s[0]!==l[0]&&!(s[0].length===1&&l[0].startsWith(s[0])))return false;
 if(s.at(-1)!==l.at(-1))return false;
 let i=0;for(const w of l)if(w===s[i]||(i===0&&s[i]?.length===1&&w.startsWith(s[i])))i++;
 return i===s.length;
}
function compatible(a:CardData,b:CardData):boolean{
 const x=a.staff,y=b.staff;
 return Boolean(x?.official&&y?.official&&a.league===b.league&&a.club===b.club&&x.role&&x.role===y.role&&x.action&&x.action===y.action&&Math.abs(Date.parse(a.date+"T12:00:00Z")-Date.parse(b.date+"T12:00:00Z"))<=7*86400000&&sameStaffName(x.name,y.name));
}
export function dedupeStaffCards(rows:CardData[]):CardData[]{
 const out:CardData[]=[],clusters:CardData[][]=[];
 for(const row of [...rows].sort((a,b)=>a.date.localeCompare(b.date))){
  if(!row.staff){out.push(row);continue;}
  if(!row.staff.official)continue;
  const matches=clusters.filter(g=>g.every(other=>compatible(other,row)));
  if(matches.length===1)matches[0].push(row);else clusters.push([row]);
 }
 for(const g of clusters){
  const first=g[0],announcement=g.find(x=>x.staff?.source==="announcement"),register=g.find(x=>x.staff?.source==="register");
  if(g.length===1){out.push(first);continue;}
  const chosen=announcement??first;
  const name=g.map(x=>x.staff!.name).sort((a,b)=>words(b).length-words(a).length||b.length-a.length)[0];
  const links=g.flatMap(x=>x.links).filter((link,i,all)=>all.findIndex(other=>other.url===link.url)===i);
  out.push({...chosen,key:first.key,date:first.date,title:name,staff:{...chosen.staff!,name},links,registrationDate:announcement&&register?register.date:undefined});
 }
 return out.sort((a,b)=>b.date.localeCompare(a.date));
}
export function projectMovementCards(rows:CardData[]):CardData[]{
 const out:CardData[]=[];
 for(const row of rows){
  if(row.staff||row.transfer){out.push(row);continue;}
  const people=row.people??[],players=people.filter(x=>x.group==="Jugadores"),staff=people.filter(x=>x.group==="Cuerpo técnico");
  const groups=new Map<string,PersonRow[]>();
  for(const person of players){
   let label=person.action;
   if(label==="Baja")label=row.league==="LMB"?"Baja de lista":"Inactivación";
   if(row.league==="LMB"&&label==="Inactivación"&&/^baja de lista/i.test(row.label))label="Baja de lista";
   if(row.league==="LMB"&&label==="Activación"&&/^alta de lista/i.test(row.label))label="Alta de lista";
   if(!groups.has(label))groups.set(label,[]);
   groups.get(label)!.push(person);
  }
  const mixed=groups.size>1||staff.length>0&&groups.size>0;
  if(mixed&&!row.partial&&groups.size>0&&[...groups.keys()].every(x=>["Activación","Inactivación","Alta de lista","Baja de lista"].includes(x))){
   for(const [label,members] of groups){
    const names=unique(members.map(x=>x.name)),verb=label==="Activación"?"activa a":label==="Inactivación"?"inactiva a":label==="Alta de lista"?"da de alta a":"da de baja a";
    out.push({...row,key:row.key+"-"+label,label,title:shortNames(names),description:row.club+" "+verb+" "+listNames(names)+".",people:members});
   }
   for(const [i,person] of staff.entries()){
    const action=person.action==="Baja"?"departure":person.action==="Interino"?"interim":"appointment";
    const verb=action==="departure"?"da de baja a":action==="interim"?"designa de forma interina a":"incorpora a";
    out.push({...row,key:row.key+"-staff-"+i,label:"Cuerpo técnico",title:person.name,description:row.club+" "+verb+" "+person.name+(person.role?" como "+person.role.toLowerCase():"")+".",people:[],staff:{name:person.name,role:staffRole(person.role),action,source:"register",official:row.officialRegister===true}});
   }
   continue;
  }
  let label=row.label;
  if(row.league==="LMP"&&!row.partial&&groups.size===1&&!staff.length&&["Altas y bajas","Baja de plantilla","Activación"].includes(label))label=[...groups.keys()][0];
  if(row.league==="LMB"&&label==="Bajas de lista")label="Baja de lista";
  const names=unique(players.map(x=>x.name));
  // Keep original list-card heading and full text; derive headings from complete, explicit names.
  const title=row.league==="LMB"&&/^(?:Alta|Baja) de lista$/.test(label)?row.title:(!row.partial&&!mixed&&names.length?shortNames(names):row.title);
  out.push({...row,label,title});
 }
 return dedupeStaffCards(out);
}
