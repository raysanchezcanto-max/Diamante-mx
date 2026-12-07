const assert=require("node:assert/strict");
const fs=require("node:fs");
const {filterMovementRows,defaultMovementFilter,movementFilterGroups}=require("../lib/movementHistoryFilters.ts");
const row=(date,label,search,groups)=>({date,label,search,groups});
const rows=[
 row("2026-11-23","Cuerpo técnico · Nombramiento","Yadier Molina",["staff"]),
 row("2026-11-19","Traspaso o derechos","Andretty Cordero Medina · Leones",["players"]),
 row("2025-12-18","Movimientos mixtos · Jugadores y cuerpo técnico","Chris Coste; José García",["players","staff"]),
 row("2025-12-18","Actualización de plantilla","Registro oficial",["unknown"]),
 row("2026-11-19","LIBERACIÓN REGISTRADA","José A. Ferrer",["players"]),
];
const find=(changes)=>filterMovementRows(rows,{...defaultMovementFilter,...changes});
assert.equal(find({query:"jose garcia"}).length,1);
assert.equal(find({query:"FERRER jose"}).length,1);
assert.equal(find({query:"yadier"}).length,1);
assert.equal(find({query:"no existe"}).length,0);
assert.equal(find({year:"2025",group:"staff"}).length,1);
assert.equal(find({group:"players"}).length,3);
assert.equal(find({group:"staff"}).length,2);
assert.equal(find({group:"unknown"}).length,1);
assert.equal(find({label:"LIBERACIÓN REGISTRADA"}).length,1);
assert.equal(find({order:"oldest"})[0],rows[2]);
assert.equal(find({})[0],rows[0]);
assert.equal(rows[4].search,"José A. Ferrer");
assert.deepEqual(movementFilterGroups("LMP","Movimientos mixtos · Jugadores y cuerpo técnico"),["players","staff"]);
assert.deepEqual(movementFilterGroups("LMB","Cuerpo técnico · Nombramiento oficial"),["staff"]);
assert.deepEqual(movementFilterGroups("MLB","Movimiento de plantilla"),["unknown"]);
assert.deepEqual(movementFilterGroups("MLB","Movimiento de plantilla",false,"Persona"),["players"]);
assert.deepEqual(movementFilterGroups("LMB","Traspaso o derechos"),["players"]);
assert.deepEqual(movementFilterGroups("LMP","Actualización de plantilla"),["unknown"]);
for(const path of ["app/equipos/mlb/[id]/page.tsx","app/equipos/lmb/[slug]/page.tsx","app/equipos/lmb/algodoneros/page.tsx","components/LmpMovementTimeline.tsx"]){
 const source=fs.readFileSync(path,"utf8");
 assert.ok(source.includes("<ClubMovementTimeline"),path);
 assert.ok(fs.readFileSync("components/ClubMovementTimeline.tsx","utf8").includes("<MovementHistoryFilters items="),path);
 assert.ok(fs.readFileSync("components/ClubMovementCard.tsx","utf8").includes("className=\"clubMovementItem\""),path);
}
for(const path of ["components/LmpDirectoryClubProfile.tsx","app/equipos/lmp/algodoneros/page.tsx"])assert.ok(fs.readFileSync(path,"utf8").includes("<LmpMovementTimeline "),path);
console.log("Movement history filters: regression checks passed");

const {projectMovementCards,dedupeStaffCards,sameStaffName}=require("../lib/movementCardPresentation.ts");
const {movementPeople}=require("../lib/movementPeople.ts");
const raw="Naranjeros de Hermosillo informa la activación de Francisco Lugo y Zac Grotz. Desactivando a Elvin Carrillo y Nick Margevicius.";
const source={key:"1",league:"LMP",club:"Naranjeros de Hermosillo",date:"2026-11-29",label:"Altas y bajas",description:raw,people:movementPeople(raw,{league:"LMP"}),links:[{url:"https://www.lmp.mx/rosters/naranjeros",text:"Consultar registro oficial LMP"}]};
const split=projectMovementCards([source]);
assert.equal(split.length,1);
assert.deepEqual(split[0].typeIds,["activation","inactivation"]);
assert.equal(split[0].description,raw);
assert.equal(filterMovementRows([{...split[0],search:raw,groups:["players"]}],{...defaultMovementFilter,label:"activation"}).length,1);
assert.equal(filterMovementRows([{...split[0],search:raw,groups:["players"]}],{...defaultMovementFilter,label:"inactivation"}).length,1);
assert.equal(source.description,raw);
assert.equal(projectMovementCards([{...source,partial:true}]).length,1);
const base={...source,key:"2",league:"LMB",club:"Leones de Yucatán",date:"2026-11-23",label:"Cuerpo técnico · Nombramiento oficial",title:"Yadier Molina",description:"Leones anunció a Yadier Molina como nuevo mánager.",people:[],staff:{name:"Yadier Molina",role:"manager",action:"appointment",official:true,source:"announcement"},links:[{url:"https://lmb.com.mx/noticias/anuncio",text:"Consultar anuncio oficial LMB"}]};
const register={...base,key:"3",date:"2026-11-24",label:"Cuerpo técnico",title:"Yadier Benjamín Matta Molina",description:"Da de alta al manager Yadier Benjamín Matta Molina.",staff:{...base.staff,name:"Yadier Benjamín Matta Molina",source:"register"},links:[{url:"https://lmb.com.mx/noticias/registro",text:"Consultar comunicado LMB"}]};
const combined=dedupeStaffCards([base,register]);assert.equal(combined.length,1);assert.equal(combined[0].date,"2026-11-23");assert.equal(combined[0].title,"Yadier Benjamín Matta Molina");assert.equal(combined[0].registrationDate,"2026-11-24");assert.equal(combined[0].links.length,2);assert.equal(combined[0].description,base.description);
assert.equal(dedupeStaffCards([base,{...register,date:"2026-12-02"}]).length,2);
assert.equal(dedupeStaffCards([base,{...register,staff:{...register.staff,action:"departure"}}]).length,2);
assert.equal(dedupeStaffCards([base,{...register,staff:{...register.staff,role:"coach de bateo"}}]).length,2);
assert.equal(dedupeStaffCards([base,{...register,staff:{...register.staff,official:false}}]).length,1);
assert.equal(sameStaffName("José Molina","Yadier Molina"),false);
assert.equal(sameStaffName("Yadier Molina","Yadier Benjamín Matta Molina"),true);
const baja={...source,league:"LMB",label:"Baja de lista",title:"Cameron Scott Gann",description:"Da de baja a Cameron Scott Gann (D/D, P, Texas, EUA) de su lista de jugadores no nacidos en México.",people:[]};
assert.equal(projectMovementCards([baja])[0].description,baja.description);assert.equal(projectMovementCards([baja])[0].title,baja.title);
const rights={...baja,label:"Traspaso o derechos",description:"El club Acereros de Monclova cede de manera definitiva los derechos de Andretty Cordero Medina al club Leones de Yucatán.",transfer:{direction:"in",otherClub:"Acereros de Monclova",heading:"DERECHOS RECIBIDOS DE"}};
assert.deepEqual(projectMovementCards([rights])[0].transfer,rights.transfer);
assert.deepEqual(projectMovementCards([rights])[0].typeIds,["trade"]);
console.log("Shared card projection and staff deduplication: OK");

const {explicitLmpRights,explicitLmpStaff}=require("../lib/lmpMovementCardDetails.ts");
const rightsExample=explicitLmpRights("Naranjeros de Hermosillo ceden los derechos definitivos del jardinero José Cardona a Yaquis de Cd. Obregón, recibiendo a cambio al jugador de cuadro Víctor Mendoza y el jardinero Miguel Guzmán.");
assert.equal(rightsExample.otherClub,"Yaquis de Obregón");
assert.deepEqual(rightsExample.rows.map(x=>[x.name,x.action]),[["José Cardona","Derechos cedidos"],["Víctor Mendoza","Derechos recibidos"],["Miguel Guzmán","Derechos recibidos"]]);
assert.equal(rightsExample.exchange,true);
const staffExample=explicitLmpStaff("Águilas de Mexicali da de alta a Gil Velázquez #4 como manager del equipo.");
assert.equal(staffExample.rows[0].name,"Gil Velázquez");
assert.equal(explicitLmpStaff("El club da de baja como manager al Sr. Félix Fermín y ocupa su lugar de manera interina, el Sr. Chris Coste.").rows.length,2);
assert.equal(explicitLmpStaff("El club activa al lanzador derecho Juan Pérez por decisión del manager.").hasStaff,false);

const {prepareLmpRosterText}=require("../lib/lmpMovementCardDetails.ts");
const {hasUnparsedRosterClauses}=require("../lib/movementPeople.ts");
const variantCases=[
 ["Yaquis de Obregón activa al receptor Nestor Ríos, e inactiva al lanzador Jesús Broca.",2],
 ["Cañeros de Los Mochis informa la activación de Brander Guevara e Irving Cota. Desactivando a Yahír Gámez y Víctor Manuel García.",4],
 ["Tomateros de Culiacán activa en su plantilla al receptor Ildelfonso Ruíz, desactivando a Kevin Robledo.",2],
 ["Charros de Jalisco informa la activación del lanzador novato Irving Vázquez, desactivando a Axel Muñoz.",2],
 ["Venados de Mazatlán informa la activación de Hendrick Briones para el segundo juego del día, desactivando a Ernesto Borges.",2],
 ["Algodoneros de Guasave desactiva al lanzador diestro Kevin Abel, en su lugar activa al lanzador derecho Ross Carver.",2],
 ["Mayos de Navojoa activa al lanzador derecho Elian Leyva #53, inactivando al lanzador derecho Oscar Soria #58.",2]
];
for(const [raw,count] of variantCases){const prepared=prepareLmpRosterText(raw);assert.equal(movementPeople(prepared,{league:"LMP"}).length,count,raw);assert.equal(hasUnparsedRosterClauses(prepared,{league:"LMP"}),false,raw);}
const reverseLoan=explicitLmpRights("Águilas de Mexicali otorga en préstamo para la Temporada 2024-25 a Gilberto Vizcarra (C) a Mayos de Navojoa.","Mayos de Navojoa");
assert.equal(reverseLoan.otherClub,"Águilas de Mexicali");
assert.equal(reverseLoan.rows[0].action,"Derechos recibidos");
assert.equal(reverseLoan.direction,"in");

const {movementCatalog,classifyMovementCard,movementTextParts,movementDescription}=require("../lib/movementCardPresentation.ts");
assert.equal(movementCatalog.LMP.some(x=>x.label==="Alta de lista"),false);
assert.equal(movementCatalog.LMB.some(x=>x.label==="Alta de lista"),true);
assert.deepEqual(classifyMovementCard({...baja,label:"Alta y activación",description:"Da de alta a Juan Pérez y lo activa."}).map(x=>x.id),["list-add","activation"]);
assert.deepEqual(classifyMovementCard({...baja,label:"Alta de lista",description:"Da de alta a Juan Pérez. Da de baja a Pedro López."}).map(x=>x.id),["list-add","list-remove"]);
assert.deepEqual(classifyMovementCard({...source,label:"Baja de plantilla",description:"Naranjeros de Hermosillo da de baja al lanzador Juan Pérez.",people:[]}).map(x=>x.id),["roster-removal"]);
assert.deepEqual(classifyMovementCard({...source,label:"Baja de plantilla",description:"Naranjeros inactiva a Juan Pérez, quien podrá ser activado a partir del día 3.",people:[]}).map(x=>x.id),["inactivation"]);
const highlighted=movementTextParts(raw,["Francisco Lugo","Zac Grotz","Elvin Carrillo","Nick Margevicius","Francisco Lúgo"]);
assert.equal(highlighted.map(x=>x.text).join(""),raw);
assert.equal(highlighted.filter(x=>x.bold).length,4);
assert.equal(movementTextParts("Juan Pérez",["Juan Perez"]).some(x=>x.bold),false);
assert.ok(movementDescription({...source,description:""}).includes("Francisco Lugo"));
assert.equal(new Set(movementCatalog.MLB.map(x=>x.id)).size,movementCatalog.MLB.length);
console.log("Fixed league catalogs, unmodified multi-type notices and exact highlighting: OK");

const {movementNames}=require("../lib/movementCardPresentation.ts");
assert.ok(movementNames(combined[0]).includes("Yadier Molina"));
assert.equal(movementTextParts("Juan Pérez-López",["Juan Pérez"]).some(x=>x.bold),false);
assert.deepEqual(classifyMovementCard({...source,label:"Altas y bajas",description:"Naranjeros inactiva a Juan Pérez, quien podrá ser activado a partir del día 3.",people:[]}).map(x=>x.id),["inactivation"]);
assert.deepEqual(classifyMovementCard({...rights,description:"El club Acereros de Monclova cede de manera definitiva los derechos de Balbino Rafael Fuenmayor Piña al club Bravos de León, equipo que lo activa en la plantilla."}).map(x=>x.id),["activation","trade"]);

// The same full-size statement precedes the existing player rows and counterpart in all leagues.
const sharedCard=fs.readFileSync("components/ClubMovementCard.tsx","utf8");
const peopleDetails=fs.readFileSync("components/MovementPeopleDetails.tsx","utf8");
assert.ok(sharedCard.indexOf("cardStyles.statement")<sharedCard.indexOf("{transfer&&<MovementPeopleDetails"));
assert.ok(sharedCard.indexOf("{transfer&&<MovementPeopleDetails")<sharedCard.indexOf("{transfer?.otherClub&&"));
assert.ok(sharedCard.indexOf("{transfer?.otherClub&&")<sharedCard.indexOf("{item.links.map"));
assert.ok(sharedCard.includes("explicitRows={transferRows} transferView"));
assert.ok(peopleDetails.includes("{!transferView&&(partial?"));
assert.ok(peopleDetails.includes("if(transferView&&!rows.length)return null"));
assert.ok(sharedCard.includes("...transferRows.map(row=>row.name)"));
const rightsText="Naranjeros de Hermosillo ceden los derechos definitivos del jardinero José Cardona a Yaquis de Cd. Obregón, recibiendo a cambio al jugador de cuadro Víctor Mendoza y el jardinero Miguel Guzmán.";
assert.equal(movementTextParts(rightsText,rightsExample.rows.map(x=>x.name)).filter(x=>x.bold).length,3);
assert.equal(movementTextParts(rightsText,rightsExample.rows.map(x=>x.name)).map(x=>x.text).join(""),rightsText);
assert.equal(movementPeople("Tampa Bay Rays registró un intercambio relacionado con Christian Koss (campocorto).",{league:"MLB",player:"Christian Koss",label:"Intercambio",direction:"received"})[0].action,"Recibido en intercambio");
assert.equal(movementPeople("Tampa Bay Rays registró un intercambio relacionado con Nick Fortes (receptor).",{league:"MLB",player:"Nick Fortes",label:"Intercambio",direction:"sent"})[0].action,"Cedido en intercambio");
assert.ok(movementDescription({...rights,description:"",title:null,people:rightsExample.rows}).includes("Miguel Guzmán"));
console.log("Shared trade statement order, full text and structured player rows: OK");

 // Recover only an explicit single-player definitive transfer with missing metadata.
 const {recoverLmbDefinitiveRights}=require("../lib/lmbMovementPresentation.ts");
 const {findLmbClubByName}=require("../lib/lmbClubs.ts");
 // Freeze the real 03/jul/2026 bulletin as captured before enrichment; archive refreshes must not break the fixture.
 const balbino={type:"Traspaso o derechos",date:"2026-07-03",title:"Balbino Rafael Fuenmayor Piña",description:"El club Acereros de Monclova cede de manera definitiva los derechos de Balbino Rafael Fuenmayor Piña #39 (D/D, jugador de cuadro, Valencia, Venezuela) al club Bravos de León, equipo que lo activa en la plantilla.",url:"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-3-de-julio-de-2026"};
 const recover=(item=balbino,slug="bravos")=>recoverLmbDefinitiveRights(item,slug,findLmbClubByName);
 const incoming=recover();
 assert.deepEqual(incoming.transfer,{direction:"in",otherClub:"Acereros de Monclova",heading:"DERECHOS RECIBIDOS DE"});
 assert.deepEqual(incoming.rows,[{name:"Balbino Rafael Fuenmayor Piña",role:"jugador de cuadro",action:"Derechos recibidos",group:"Jugadores"}]);
 assert.equal(recover(balbino,"acereros").rows[0].action,"Derechos cedidos");
 assert.equal(recover(balbino,"leones"),undefined);
 assert.equal(recover({...balbino,direction:"out"}),undefined);
 assert.equal(recover({...balbino,otherClub:"Leones de Yucatán"}),undefined);
 assert.equal(recover({...balbino,exchange:true}),undefined);
 assert.equal(recover({...balbino,url:"https://example.com/boletin"}),undefined);
 assert.equal(recover({...balbino,description:balbino.description.replace("Acereros de Monclova","Club desconocido")}),undefined);
 assert.equal(recover({...balbino,description:balbino.description.replace("Balbino Rafael Fuenmayor Piña","José Ángel Chávez y Juan Pérez")}),undefined);
 assert.equal(recover({...balbino,description:balbino.description.replace("jugador de cuadro","entrenador")}),undefined);
 assert.equal(recover({...balbino,description:balbino.description.replace("cede de manera definitiva los derechos de","asigna en préstamo a")}),undefined);
 assert.equal(recover({...balbino,description:balbino.description.replace("cede de manera definitiva","no cede de manera definitiva")}),undefined);
 assert.equal(recover({...balbino,description:balbino.description+" El club Bravos de León cede los derechos de otro jugador."}),undefined);
 const enriched={...rights,description:balbino.description,transfer:incoming.transfer,people:incoming.rows,transferRows:incoming.rows};
 assert.deepEqual(projectMovementCards([enriched])[0].typeIds,["activation","trade"]);
 assert.equal(movementDescription(enriched),balbino.description);
 assert.equal(movementTextParts(balbino.description,incoming.rows.map(x=>x.name)).map(x=>x.text).join(""),balbino.description);
 const lmbAdapter=fs.readFileSync("lib/lmbMovementCards.ts","utf8");
 assert.ok(lmbAdapter.includes("recoverLmbDefinitiveRights(item,slug,findLmbClubByName)"));
 assert.ok(lmbAdapter.includes("transferRows:recovered?.rows"));
 console.log("LMB definitive rights metadata recovery: OK");
 
// Multiple definitive rights: real, immutable archived bulletin fixtures.
const {recoverLmbMultipleRights}=require("../lib/lmbMovementPresentation.ts");
const twoRights={"type":"Traspaso o derechos","date":"2025-10-10","description":"El club Rieleros de Aguascalientes recibe los derechos de manera definitiva de Víctor Arano y Fernando Villalobos procedentes del club Diablos Rojos del México.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-10-de-octubre-de-2025"};
const pirateRights={"type":"Traspaso o derechos","date":"2026-11-20","description":"Asimismo, el club Piratas de Campeche cede de manera definitiva los derechos de Andrew Patrick Stevenson (Z/Z, jardinero, Louisiana, EUA) y Joseph Bryan Record (D/D, P, California, EUA) al club Algodoneros de Unión Laguna.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-20-de-noviembre-de-2026","direction":"out","otherClub":"Algodoneros de Unión Laguna"};
const threeRights={"type":"Traspaso o derechos","date":"2026-10-06","description":"Asimismo, el club Caliente de Durango cede de manera definitiva los derechos de Aaron Lee Brooks (D/D, P, California, EUA), James Ryan Nelson (D/D, jugador de cuadro, Florida, EUA) y Manuel Alejandro Urías (D/D, receptor, Los Mochis, Sinaloa) al club Leones de Yucatán.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-6-de-octubre-de-2026","direction":"in","otherClub":"Caliente de Durango"};
const multi=(item,slug)=>recoverLmbMultipleRights(item,slug,findLmbClubByName);
const diabloResult=multi(twoRights,"diablos-rojos");
assert.deepEqual(diabloResult.transfer,{direction:"out",otherClub:"Rieleros de Aguascalientes",heading:"DERECHOS CEDIDOS A"});
assert.deepEqual(diabloResult.rows,[{name:"Víctor Arano",role:"",action:"Derechos cedidos",group:"Jugadores"},{name:"Fernando Villalobos",role:"",action:"Derechos cedidos",group:"Jugadores"}]);
assert.deepEqual(multi(twoRights,"rieleros").rows.map(x=>x.action),["Derechos recibidos","Derechos recibidos"]);
assert.equal(multi(twoRights,"leones"),undefined);
assert.equal(multi({...twoRights,direction:"in"},"diablos-rojos"),undefined);
assert.equal(multi({...twoRights,otherClub:"Bravos de León"},"diablos-rojos"),undefined);
assert.equal(multi({...twoRights,exchange:true},"diablos-rojos"),undefined);
assert.equal(multi({...twoRights,url:"https://example.com/boletin"},"diablos-rojos"),undefined);
assert.equal(multi({...twoRights,description:twoRights.description.replace("Fernando Villalobos","otros jugadores")},"diablos-rojos"),undefined);
assert.equal(multi({...twoRights,description:twoRights.description.replace("Fernando Villalobos","Víctor Arano")},"diablos-rojos"),undefined);
assert.equal(multi({...twoRights,description:twoRights.description.replace("recibe los derechos","no recibe los derechos")},"diablos-rojos"),undefined);
assert.equal(multi({...twoRights,description:twoRights.description.replace("Fernando Villalobos","el entrenador Fernando Villalobos")},"diablos-rojos"),undefined);
assert.equal(multi(balbino,"bravos"),undefined);
assert.deepEqual(multi(pirateRights,"piratas").rows.map(x=>[x.name,x.role,x.action]),[["Andrew Patrick Stevenson","jardinero","Derechos cedidos"],["Joseph Bryan Record","P","Derechos cedidos"]]);
assert.equal(multi(pirateRights,"algodoneros"),undefined); // structured direction belongs to Piratas
assert.deepEqual(multi({...pirateRights,direction:"in",otherClub:"Piratas de Campeche"},"algodoneros").rows.map(x=>x.action),["Derechos recibidos","Derechos recibidos"]);
assert.equal(multi({...pirateRights,description:pirateRights.description.replace("(D/D, P, California, EUA)","(entrenador)")},"piratas"),undefined);
assert.equal(multi({...pirateRights,description:pirateRights.description.replace(" y Joseph"," y otros jugadores y Joseph")},"piratas"),undefined);
assert.deepEqual(multi(threeRights,"leones").rows.map(x=>x.name),["Aaron Lee Brooks","James Ryan Nelson","Manuel Alejandro Urías"]);
const multiCard={...rights,description:twoRights.description,transfer:diabloResult.transfer,people:diabloResult.rows,transferRows:diabloResult.rows};
assert.equal(projectMovementCards([multiCard]).length,1);
assert.deepEqual(projectMovementCards([multiCard])[0].typeIds,["trade"]);
assert.equal(movementTextParts(twoRights.description,diabloResult.rows.map(x=>x.name)).filter(x=>x.bold).length,2);
assert.equal(movementDescription(multiCard),twoRights.description);
assert.ok(lmbAdapter.includes("recoverLmbMultipleRights(item,slug,findLmbClubByName)"));
console.log("LMB multiple definitive rights recovery: OK");
 
// Abbreviated outgoing definitive rights: never infer direction from a shortened text.
const {recoverLmbAbbreviatedRights}=require("../lib/lmbMovementPresentation.ts");
const {getLmbClub}=require("../lib/lmbClubs.ts");
const shortRights={"type":"Cesión de derechos","date":"2026-10-01","description":"Se cedieron definitivamente a Leones de Yucatán los derechos de José Marcos Torres Muro y Matthew James Foster.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-1-de-octubre-de-2026","direction":"out","otherClub":"Leones de Yucatán"};
const reciprocalRights={"type":"Traspaso o derechos","date":"2026-10-01","description":"El club Algodoneros de Unión Laguna cede de manera definitiva los derechos de José Marcos Torres Muro (Z/Z, P, Caracas, Venezuela) y Matthew James Foster (D/D, P, Alabama, EUA) al club Leones de Yucatán.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-1-de-octubre-de-2026","direction":"in","otherClub":"Algodoneros de Unión Laguna"};
const shortRecover=(item=shortRights,slug="algodoneros")=>recoverLmbAbbreviatedRights(item,slug,findLmbClubByName,getLmbClub);
const shortResult=shortRecover();
assert.deepEqual(shortResult.transfer,{direction:"out",otherClub:"Leones de Yucatán",heading:"DERECHOS CEDIDOS A"});
assert.deepEqual(shortResult.rows,[{name:"José Marcos Torres Muro",role:"",action:"Derechos cedidos",group:"Jugadores"},{name:"Matthew James Foster",role:"",action:"Derechos cedidos",group:"Jugadores"}]);
const reciprocalResult=multi(reciprocalRights,"leones");
assert.deepEqual(reciprocalResult.rows.map(x=>x.name),shortResult.rows.map(x=>x.name));
assert.deepEqual(reciprocalResult.rows.map(x=>x.action),["Derechos recibidos","Derechos recibidos"]);
assert.equal(shortRecover({...shortRights,direction:undefined}),undefined);
assert.equal(shortRecover({...shortRights,direction:"in"}),undefined);
assert.equal(shortRecover({...shortRights,otherClub:undefined}),undefined);
assert.equal(shortRecover({...shortRights,otherClub:"Bravos de León"}),undefined);
assert.equal(shortRecover(shortRights,"leones"),undefined);
assert.equal(shortRecover(shortRights,"unknown"),undefined);
assert.equal(shortRecover({...shortRights,exchange:true}),undefined);
assert.equal(shortRecover({...shortRights,sourceKind:"official-appointment"}),undefined);
assert.equal(shortRecover({...shortRights,url:"https://example.com/boletin"}),undefined);
assert.equal(shortRecover({...shortRights,description:shortRights.description.replace("Se cedieron","No se cedieron")}),undefined);
assert.equal(shortRecover({...shortRights,description:shortRights.description.replace("definitivamente","en préstamo")}),undefined);
assert.equal(shortRecover({...shortRights,description:shortRights.description.replace("Matthew James Foster","otros jugadores")}),undefined);
assert.equal(shortRecover({...shortRights,description:shortRights.description.replace("Matthew James Foster","Coach Juan Pérez")}),undefined);
assert.equal(shortRecover({...shortRights,description:shortRights.description.replace("Matthew James Foster","Acereros de Monclova")}),undefined);
assert.equal(shortRecover({...shortRights,description:shortRights.description.replace("Matthew James Foster","José Marcos Torres Muro")}),undefined);
assert.equal(shortRecover({...shortRights,description:shortRights.description.replace(" y Matthew James Foster","")}),undefined);
const shortCard={...rights,description:shortRights.description,transfer:shortResult.transfer,people:shortResult.rows,transferRows:shortResult.rows};
assert.equal(projectMovementCards([shortCard]).length,1);
assert.deepEqual(projectMovementCards([shortCard])[0].typeIds,["trade"]);
assert.equal(movementTextParts(shortRights.description,shortResult.rows.map(x=>x.name)).filter(x=>x.bold).length,2);
assert.equal(movementDescription(shortCard),shortRights.description);
assert.ok(lmbAdapter.includes("recoverLmbAbbreviatedRights(item,slug,findLmbClubByName,getLmbClub)"));
console.log("LMB abbreviated definitive rights recovery: OK");
 
// Explicit season loans: keep direction and distinguish them from definitive rights.
const {recoverLmbSeasonLoan}=require("../lib/lmbMovementPresentation.ts");
const seasonLoans=[{"slug":"algodoneros","name":"Kevin Robledo López","direction":"out","other":"Dorados de Chihuahua","reverse":"dorados","item":{"type":"Traspaso o derechos","date":"2026-11-09","description":"Además, el club Algodoneros de Unión Laguna asigna en préstamo por la temporada 2027 a Kevin Robledo López (D/D, receptor, Chihuahua, Chihuahua) al club Dorados de Chihuahua.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-9-de-noviembre-de-2026"}},{"slug":"leones","name":"Juan Bernabé Uriarte Soto","direction":"in","other":"Caliente de Durango","reverse":"caliente","item":{"type":"Traspaso o derechos","date":"2026-10-13","description":"El club Caliente de Durango coloca a préstamo por la temporada 2027 a Juan Bernabé Uriarte Soto (D/D, receptor, Los Mochis, Sinaloa) con el club Leones de Yucatán.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-13-de-octubre-de-2026"}},{"slug":"dorados","name":"Joel Alonso Flores Balderrama","direction":"in","other":"Bravos de León","reverse":"bravos","item":{"type":"Traspaso o derechos","date":"2026-04-14","description":"El club Bravos de León asigna en préstamo por la temporada 2026 a Joel Alonso Flores Balderrama (D/D, jugador de cuadro, Delicias, Chihuahua) al club Dorados de Chihuahua.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-14-de-abril-de-2026"}},{"slug":"conspiradores","name":"Christopher Escárrega","direction":"out","other":"Caliente de Durango","reverse":"caliente","item":{"type":"Traspaso o derechos","date":"2026-07-17","description":"El club Conspiradores de Querétaro asigna en préstamo por la temporada 2026 a Christopher Escárrega (D/A, receptor, Uriangato, Guanajuato) al club Caliente de Durango, con autorización del club Sultanes de Monterrey.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-17-de-julio-de-2026"}}];
const loan=(item,slug)=>recoverLmbSeasonLoan(item,slug,findLmbClubByName);
for(const fixture of seasonLoans){
 const {item,slug,name,direction,other,reverse}=fixture;
 const result=loan(item,slug);
 assert.equal(result.transfer.direction,direction);
 assert.equal(result.transfer.otherClub,other);
 assert.equal(result.transfer.heading,direction==="out"?"CEDIDO EN PRÉSTAMO A":"RECIBIDO EN PRÉSTAMO DE");
 assert.equal(result.rows.length,1);
 assert.equal(result.rows[0].name,name);
 assert.equal(result.rows[0].action,direction==="out"?"Cedido en préstamo":"Recibido en préstamo");
 assert.equal(loan(item,reverse).transfer.direction,direction==="out"?"in":"out");
 assert.equal(loan({...item,direction:direction==="out"?"in":"out"},slug),undefined);
 assert.equal(loan({...item,otherClub:"Diablos Rojos del México"},slug),undefined);
 assert.equal(loan({...item,exchange:true},slug),undefined);
 assert.equal(loan({...item,sourceKind:"official-appointment"},slug),undefined);
 assert.equal(loan({...item,url:"https://example.com/boletin"},slug),undefined);
 const projected=projectMovementCards([{...rights,description:item.description,transfer:result.transfer,people:result.rows,transferRows:result.rows}]);
 assert.equal(projected.length,1);
 assert.deepEqual(projected[0].typeIds,["trade"]);
 assert.equal(movementDescription(projected[0]),item.description);
}
const loanAuth=seasonLoans[3];
assert.equal(loan(loanAuth.item,"sultanes"),undefined);
assert.equal(loan({...loanAuth.item,description:loanAuth.item.description.replace("Sultanes de Monterrey","Club desconocido")},"conspiradores"),undefined);
const loanFirst=seasonLoans[0].item;
assert.equal(loan({...loanFirst,description:loanFirst.description.replace("asigna en préstamo","no asigna en préstamo")},"algodoneros"),undefined);
assert.equal(loan({...loanFirst,description:loanFirst.description.replace("receptor","entrenador")},"algodoneros"),undefined);
assert.equal(loan({...loanFirst,description:loanFirst.description+" El club Dorados de Chihuahua cede derechos de otro jugador."},"algodoneros"),undefined);
assert.equal(loan(balbino,"bravos"),undefined);
assert.ok(lmbAdapter.includes("recoverLmbSeasonLoan(item,slug,findLmbClubByName)"));
assert.ok(peopleDetails.includes("Derechos cedidos|Derechos de preferencia cedidos|Cedido")&&peopleDetails.includes("Derechos recibidos|Derechos de preferencia recibidos|Recibido"));
console.log("LMB explicit season loans: OK");
 
// A loan recall returns a player without implying a permanent rights transfer.
const {recoverLmbLoanRecall}=require("../lib/lmbMovementPresentation.ts");
const recallFixture={"type":"Traspaso o derechos","date":"2026-06-12","description":"Asimismo, el club Toros de Tijuana hace válido el rellamado de 24 horas por el jugador Román Alí Solís (D/D, receptor, Mexicali, Baja California) que estaba préstamo con el club El Águila de Veracruz.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-12-de-junio-de-2026"};
const recall=(item=recallFixture,slug="el-aguila")=>recoverLmbLoanRecall(item,slug,findLmbClubByName);
const recalled=recall();
assert.deepEqual(recalled.transfer,{direction:"out",otherClub:"Toros de Tijuana",heading:"RELLAMADO POR"});
assert.deepEqual(recalled.rows,[{name:"Román Alí Solís",role:"receptor",action:"Cedido de vuelta por rellamado",group:"Jugadores"}]);
const recallIn=recall(recallFixture,"toros");
assert.deepEqual(recallIn.transfer,{direction:"in",otherClub:"El Águila de Veracruz",heading:"RELLAMADO DESDE"});
assert.equal(recallIn.rows[0].action,"Recibido por rellamado");
assert.equal(recall(recallFixture,"leones"),undefined);
assert.equal(recall({...recallFixture,direction:"in"}),undefined);
assert.equal(recall({...recallFixture,otherClub:"Leones de Yucatán"}),undefined);
assert.equal(recall({...recallFixture,exchange:true}),undefined);
assert.equal(recall({...recallFixture,sourceKind:"official-appointment"}),undefined);
assert.equal(recall({...recallFixture,url:"https://example.com/boletin"}),undefined);
assert.equal(recall({...recallFixture,description:recallFixture.description.replace("hace válido","no hace válido")}),undefined);
assert.equal(recall({...recallFixture,description:recallFixture.description.replace("hace válido","podría hacer válido")}),undefined);
assert.equal(recall({...recallFixture,description:recallFixture.description.replace("receptor","entrenador")}),undefined);
assert.equal(recall({...recallFixture,description:recallFixture.description.replace("Toros de Tijuana","Club desconocido")}),undefined);
assert.equal(recall({...recallFixture,description:recallFixture.description.replace("Toros de Tijuana","El Águila de Veracruz")}),undefined);
assert.equal(recall({...recallFixture,description:recallFixture.description+" El club Toros de Tijuana cede derechos."}),undefined);
assert.equal(recall(seasonLoans[0].item,"algodoneros"),undefined);
assert.equal(loan(recallFixture,"el-aguila"),undefined);
const recallCard=projectMovementCards([{...rights,description:recallFixture.description,transfer:recalled.transfer,people:recalled.rows,transferRows:recalled.rows}]);
assert.equal(recallCard.length,1);
assert.deepEqual(recallCard[0].typeIds,["trade"]);
assert.equal(movementDescription(recallCard[0]),recallFixture.description);
assert.equal(movementTextParts(recallFixture.description,["Román Alí Solís"]).filter(x=>x.bold).length,1);
assert.ok(lmbAdapter.includes("recoverLmbLoanRecall(item,slug,findLmbClubByName)"));
console.log("LMB explicit loan recall: OK");
 
// Mixed bulletin: two independently validated operations, one counterpart and card.
const {recoverLmbMixedLoanRights}=require("../lib/lmbMovementPresentation.ts");
const mixedLoanRights={"type":"Traspaso o derechos","date":"2026-04-14","description":"El club Charros de Jalisco asigna en préstamo por la temporada 2026 a Luis Alejandro Villavicencio Zuñiga (D/D, P, Guaymas, Sonora) al club Dorados de Chihuahua. Asimismo, el club Charros de Jalisco cede de manera definitiva los derechos de Gustavo Iván Ruiz Gamboa (D/D, receptor, Veracruz, Veracruz) al club Dorados de Chihuahua.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-14-de-abril-de-2026","direction":"in","otherClub":"Charros de Jalisco asigna en préstamo por la temporada 2026 a Luis Alejandro Villavicencio Zuñiga (D/D, P, Guaymas, Sonora) al club Dorados de Chihuahua. Asimismo, el club Charros de Jalisco"};
const mixed=(item=mixedLoanRights,slug="dorados")=>recoverLmbMixedLoanRights(item,slug,findLmbClubByName);
const mixedResult=mixed();
assert.deepEqual(mixedResult.transfer,{direction:"in",otherClub:"Charros de Jalisco",heading:"MOVIMIENTOS RECIBIDOS DE"});
assert.deepEqual(mixedResult.rows,[{name:"Luis Alejandro Villavicencio Zuñiga",role:"P",action:"Recibido en préstamo",group:"Jugadores"},{name:"Gustavo Iván Ruiz Gamboa",role:"receptor",action:"Derechos recibidos",group:"Jugadores"}]);
assert.deepEqual(mixed({...mixedLoanRights,direction:"out",otherClub:"Dorados de Chihuahua"},"charros").rows.map(x=>x.action),["Cedido en préstamo","Derechos cedidos"]);
assert.equal(mixed({...mixedLoanRights,otherClub:"Charros de Jalisco"}).transfer.otherClub,"Charros de Jalisco");
assert.equal(mixed({...mixedLoanRights,direction:undefined,otherClub:undefined}).rows.length,2);
assert.equal(mixed(mixedLoanRights,"toros"),undefined);
assert.equal(mixed({...mixedLoanRights,direction:"out"}),undefined);
assert.equal(mixed({...mixedLoanRights,otherClub:"Leones de Yucatán"}),undefined);
assert.equal(mixed({...mixedLoanRights,otherClub:"Texto desconocido"}),undefined);
assert.equal(mixed({...mixedLoanRights,exchange:true}),undefined);
assert.equal(mixed({...mixedLoanRights,sourceKind:"official-appointment"}),undefined);
assert.equal(mixed({...mixedLoanRights,url:"https://example.com/boletin"}),undefined);
const cleanMixed={...mixedLoanRights,otherClub:undefined};
assert.equal(mixed({...cleanMixed,description:cleanMixed.description.replace("Asimismo, el club Charros de Jalisco","Asimismo, el club Bravos de León")}),undefined);
assert.equal(mixed({...cleanMixed,description:cleanMixed.description.replace("cede de manera definitiva","no cede de manera definitiva")}),undefined);
assert.equal(mixed({...cleanMixed,description:cleanMixed.description.replace("Gustavo Iván Ruiz Gamboa","Luis Alejandro Villavicencio Zuñiga")}),undefined);
assert.equal(mixed({...cleanMixed,description:cleanMixed.description.replace("receptor","entrenador")}),undefined);
assert.equal(mixed({...cleanMixed,description:cleanMixed.description+" El club Charros de Jalisco cede otro jugador."}),undefined);
assert.equal(mixed({...cleanMixed,description:cleanMixed.description.replace(" al club Dorados de Chihuahua."," al club Dorados de Chihuahua, equipo que lo activa en la plantilla.")}),undefined);
assert.equal(mixed(seasonLoans[0].item,"algodoneros"),undefined);
const mixedCard=projectMovementCards([{...rights,description:mixedLoanRights.description,transfer:mixedResult.transfer,people:mixedResult.rows,transferRows:mixedResult.rows}]);
assert.equal(mixedCard.length,1);
assert.deepEqual(mixedCard[0].typeIds,["trade"]);
assert.equal(movementDescription(mixedCard[0]),mixedLoanRights.description);
assert.equal(movementTextParts(mixedLoanRights.description,mixedResult.rows.map(x=>x.name)).filter(x=>x.bold).length,2);
assert.ok(lmbAdapter.includes("recoverLmbMixedLoanRights(item,slug,findLmbClubByName)"));
console.log("LMB mixed loan and definitive rights: OK");
 
// Staff rights belong to coaching staff and remain searchable under both filters.
const {recoverLmbStaffRights}=require("../lib/lmbMovementPresentation.ts");
const staffRightsFixture={"type":"Traspaso o derechos","date":"2026-10-29","description":"Asimismo, el club Tecos de los Dos Laredos cede de manera definitiva los derechos del entrenador José Ángel Chávez al club Conspiradores de Querétaro.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-29-de-octubre-de-2026"};
const staffRightsRecover=(item=staffRightsFixture,slug="conspiradores")=>recoverLmbStaffRights(item,slug,findLmbClubByName);
const staffRightsResult=staffRightsRecover();
assert.deepEqual(staffRightsResult.transfer,{direction:"in",otherClub:"Tecos de los Dos Laredos",heading:"DERECHOS RECIBIDOS DE"});
assert.deepEqual(staffRightsResult.rows,[{name:"José Ángel Chávez",role:"entrenador",action:"Derechos recibidos",group:"Cuerpo técnico"}]);
assert.equal(staffRightsRecover(staffRightsFixture,"tecos").rows[0].action,"Derechos cedidos");
assert.equal(staffRightsRecover({...staffRightsFixture,type:"Cuerpo técnico"}).rows[0].group,"Cuerpo técnico");
assert.equal(staffRightsRecover(staffRightsFixture,"leones"),undefined);
assert.equal(staffRightsRecover({...staffRightsFixture,direction:"out"}),undefined);
assert.equal(staffRightsRecover({...staffRightsFixture,otherClub:"Leones de Yucatán"}),undefined);
assert.equal(staffRightsRecover({...staffRightsFixture,exchange:true}),undefined);
assert.equal(staffRightsRecover({...staffRightsFixture,sourceKind:"official-appointment"}),undefined);
assert.equal(staffRightsRecover({...staffRightsFixture,url:"https://example.com/boletin"}),undefined);
assert.equal(staffRightsRecover({...staffRightsFixture,description:staffRightsFixture.description.replace("cede de manera definitiva","no cede de manera definitiva")}),undefined);
assert.equal(staffRightsRecover({...staffRightsFixture,description:staffRightsFixture.description.replace("entrenador","jugador")}),undefined);
assert.equal(staffRightsRecover({...staffRightsFixture,description:staffRightsFixture.description.replace("José Ángel Chávez","José Ángel Chávez y Juan Pérez")}),undefined);
assert.equal(staffRightsRecover({...staffRightsFixture,description:staffRightsFixture.description+" El club anuncia una contratación."}),undefined);
assert.equal(staffRightsRecover(balbino,"bravos"),undefined);
const staffRightsCard={...rights,key:"staff-rights",club:"Conspiradores de Querétaro",date:staffRightsFixture.date,label:"Cuerpo técnico",description:staffRightsFixture.description,transfer:staffRightsResult.transfer,people:staffRightsResult.rows,transferRows:staffRightsResult.rows};
const staffRightsProjected=projectMovementCards([staffRightsCard]);
assert.equal(staffRightsProjected.length,1);
assert.deepEqual(staffRightsProjected[0].typeIds,["trade","staff"]);
assert.deepEqual(staffRightsProjected[0].badges,["Traspaso o derechos","Cuerpo técnico"]);
assert.equal(staffRightsProjected[0].people.filter(x=>x.group==="Jugadores").length,0);
assert.equal(movementDescription(staffRightsProjected[0]),staffRightsFixture.description);
assert.equal(movementTextParts(staffRightsFixture.description,["José Ángel Chávez"]).filter(x=>x.bold).length,1);
assert.ok(lmbAdapter.includes("recoverLmbStaffRights(item,slug,findLmbClubByName)"));
assert.ok(lmbAdapter.includes('staff:isStaff&&!staffTransfer?'));
console.log("LMB explicit coaching staff rights: OK");
 
// Prevent incidental "procedente" from becoming a trade, without modifying archives.
const {hasLmbTransferSignal,recoverLmbInjuredListLabel}=require("../lib/lmbMovementPresentation.ts");
const injuredFalsePositives=[{"slug":"sultanes","name":"Richard Agustín Rodríguez","ids":["injured-list"],"item":{"type":"Traspaso o derechos","date":"2026-07-16","title":"Richard Agustín Rodríguez","description":"Coloca a Richard Agustín Rodríguez (D/D, P, Santiago, República Dominicana) en su lista de jugadores no nacidos en México, procedente de su lista de lesionados de 15 días.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-16-de-julio-de-2026"}},{"slug":"bravos","name":"Francisco Alberto Pérez","ids":["activation","injured-list"],"item":{"type":"Traspaso o derechos","date":"2026-05-23","title":"Francisco Alberto Pérez","description":"Coloca a Francisco Alberto Pérez #64 (Z/S, P, Loma de Cabrera, Venezuela) en su lista de jugadores no nacidos en México (procedente de su lista de jugadores lesionados de 15 días) y lo activa en la plantilla.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-23-de-mayo-de-2026"}},{"slug":"conspiradores","name":"Stephen Gonsálvez","ids":["injured-list"],"item":{"type":"Traspaso o derechos","date":"2026-07-17","title":"Stephen Gonsálvez","description":"Coloca a Stephen Gonsálvez (Z/Z, P, California) en su lista de jugadores no nacidos en México, procedente de su lista de lesionados de 15 días.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-17-de-julio-de-2026"}}];
for(const {item,name,ids} of injuredFalsePositives){
 assert.equal(hasLmbTransferSignal(item.description),false);
 const corrected=recoverLmbInjuredListLabel(item);
 assert.equal(corrected,"Lista de lesionados");
 const projected=projectMovementCards([{...rights,transfer:undefined,transferRows:undefined,label:corrected,description:item.description,title:name,people:movementPeople(item.description,{league:"LMB"})}]);
 assert.equal(projected.length,1);
 assert.deepEqual(projected[0].typeIds,ids);
 assert.equal(movementDescription(projected[0]),item.description);
 assert.equal(recoverLmbInjuredListLabel({...item,direction:"in"}),undefined);
 assert.equal(recoverLmbInjuredListLabel({...item,otherClub:"Leones de Yucatán"}),undefined);
 assert.equal(recoverLmbInjuredListLabel({...item,exchange:true}),undefined);
 assert.equal(recoverLmbInjuredListLabel({...item,sourceKind:"official-appointment"}),undefined);
 assert.equal(recoverLmbInjuredListLabel({...item,url:"https://example.com/boletin"}),undefined);
 assert.equal(recoverLmbInjuredListLabel({...item,description:item.description+" El club cede los derechos de Juan Pérez."}),undefined);
 assert.equal(recoverLmbInjuredListLabel({...item,description:item.description.replace("Coloca a","No coloca a")}),undefined);
}
for(const text of ["cede","cedió","cedieron","cedidos","cesión","derechos","préstamo","préstamos",balbino.description,twoRights.description,shortRights.description,recallFixture.description,mixedLoanRights.description,staffRightsFixture.description])assert.equal(hasLmbTransferSignal(text),true,text);
for(const text of ["procedente","procedentes","procedimiento","procedencia","antecedentes"])assert.equal(hasLmbTransferSignal(text),false,text);
assert.equal(recoverLmbInjuredListLabel(balbino),undefined);
assert.equal(recoverLmbInjuredListLabel(mixedLoanRights),undefined);
assert.ok(lmbAdapter.includes("recoverLmbInjuredListLabel(item)"));
assert.ok(lmbAdapter.includes("correctedListLabel?undefined:recovered?.transfer"));
assert.ok(fs.readFileSync("lib/lmbMovements.ts","utf8").includes('if (hasLmbTransferSignal(text)) return "Traspaso o derechos";'));
console.log("LMB injured-list false-positive prevention: OK");
 
// Complete the six remaining structured LMB cards without inventing reciprocal records.
const {recoverLmbRemainingRights}=require("../lib/lmbMovementPresentation.ts");
const remainingRightsFixtures=[{"slug":"algodoneros","rows":[["Julián André Escobedo","Derechos cedidos"]],"item":{"type":"Cesión de derechos","date":"2026-10-07","description":"Algodoneros cedió definitivamente los derechos del jardinero Julián André Escobedo a Leones de Yucatán.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-7-de-octubre-de-2026","direction":"out","otherClub":"Leones de Yucatán"}},{"slug":"tecos","rows":[["Édgar José de Jesús Navarro Espósito","Derechos recibidos"]],"item":{"type":"Traspaso o derechos","date":"2026-11-19","description":"Asimismo, el club Dorados de Chihuahua cede de manera definitiva los derechos de Édgar José de Jesús Navarro Espósito (D/D, P, Ciudad Bolívar, Venezuela) al club Tecos de los Dos Laredos.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-19-de-noviembre-de-2026","direction":"in","otherClub":"Dorados de Chihuahua"}},{"slug":"dorados","rows":[["Édgar José de Jesús Navarro Espósito","Derechos cedidos"]],"item":{"type":"Traspaso o derechos","date":"2026-11-19","description":"Asimismo, el club Dorados de Chihuahua cede de manera definitiva los derechos de Édgar José de Jesús Navarro Espósito (D/D, P, Ciudad Bolívar, Venezuela) al club Tecos de los Dos Laredos.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-19-de-noviembre-de-2026","direction":"out","otherClub":"Tecos de los Dos Laredos"}},{"slug":"piratas","rows":[["Luis David Perdomo","Derechos de preferencia cedidos"]],"item":{"type":"Traspaso o derechos","date":"2026-07-01","description":"El club Piratas de Campeche cede de manera definitiva los derechos de preferencia de Luis David Perdomo (D/D, P, Santo Domingo, República Dominicana) al club Toros de Tijuana.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-1-de-julio-de-2026","direction":"out","otherClub":"Toros de Tijuana"}},{"slug":"caliente","rows":[["Nicholas Billy Williams","Derechos cedidos"],["Arturo Omar Rodríguez Macías","Derechos recibidos"]],"item":{"type":"Traspaso o derechos","date":"2026-11-10","description":"El club Caliente de Durango cede de manera definitiva los derechos de Nicholas Billy Williams (Z/Z, jardinero, Texas, EUA) al club Conspiradores de Querétaro. Asimismo, el club Conspiradores de Querétaro cede de manera definitiva los derechos de Arturo Omar Rodríguez Macías (D/D, receptor, Monterrey, Nuevo León) al club Caliente de Durango.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-10-de-noviembre-de-2026","otherClub":"Conspiradores de Querétaro","exchange":true}},{"slug":"dorados","rows":[["Erick Vicente Valenzuela Cozari","Derechos recibidos"],["Alan Oziel Flores García","Derechos cedidos"]],"item":{"type":"Traspaso o derechos","date":"2026-09-17","description":"El club Tigres de Quintana Roo cede de manera definitiva los derechos de Erick Vicente Valenzuela Cozari (D/D, P, Los Mochis, Sinaloa) al club Dorados de Chihuahua. Asimismo, el club Dorados de Chihuahua cede de manera definitiva los derechos de Alan Oziel Flores García (D/A, jugador de cuadro, Guadalajara, Jalisco) al club Tigres de Quintana Roo.","url":"https://lmb.com.mx/noticias/lmb-movimientos-en-listas-de-reserva-17-de-septiembre-de-2026","otherClub":"Tigres de Quintana Roo","exchange":true}}];
const remaining=(item,slug)=>recoverLmbRemainingRights(item,slug,findLmbClubByName);
for(const {item,slug,rows} of remainingRightsFixtures){
 const result=remaining(item,slug);
 assert.ok(result,slug+" "+item.description);
 assert.deepEqual(result.rows.map(x=>[x.name,x.action]),rows);
 assert.equal(result.transfer.otherClub,item.otherClub);
 assert.equal(result.transfer.direction,item.direction);
 assert.equal(Boolean(result.transfer.exchange),Boolean(item.exchange));
 assert.ok(result.rows.every(x=>x.group==="Jugadores"&&x.role));
 assert.equal(remaining({...item,otherClub:"Bravos de León"},slug),undefined);
 assert.equal(remaining({...item,otherClub:undefined},slug),undefined);
 assert.equal(remaining({...item,url:"https://example.com/boletin"},slug),undefined);
 assert.equal(remaining({...item,sourceKind:"official-appointment"},slug),undefined);
 assert.equal(remaining({...item,description:item.description+" El club informa otra operación."},slug),undefined);
 const projected=projectMovementCards([{...rights,description:item.description,transfer:result.transfer,people:result.rows,transferRows:result.rows}]);
 assert.equal(projected.length,1);
 assert.deepEqual(projected[0].typeIds,["trade"]);
 assert.equal(movementDescription(projected[0]),item.description);
 assert.equal(movementTextParts(item.description,result.rows.map(x=>x.name)).filter(x=>x.bold).length,rows.length);
}
const exchangeFixture=remainingRightsFixtures[4];
assert.equal(remaining({...exchangeFixture.item,exchange:false},exchangeFixture.slug),undefined);
assert.equal(remaining({...exchangeFixture.item,direction:"in"},exchangeFixture.slug),undefined);
for(const fixture of remainingRightsFixtures.filter(x=>x.item.exchange)){
 const firstDirection=fixture.rows[0][1]==="Derechos cedidos"?"out":"in";
 const liveResult=remaining({...fixture.item,direction:firstDirection},fixture.slug);
 assert.deepEqual(liveResult.rows.map(x=>[x.name,x.action]),fixture.rows);
 assert.equal(liveResult.transfer.direction,undefined);
 assert.equal(liveResult.transfer.exchange,true);
 assert.equal(remaining({...fixture.item,direction:firstDirection==="out"?"in":"out"},fixture.slug),undefined);
}
assert.equal(remaining({...exchangeFixture.item,description:exchangeFixture.item.description.replace("Asimismo, el club Conspiradores de Querétaro","Asimismo, el club Bravos de León")},exchangeFixture.slug),undefined);
assert.equal(remaining({...exchangeFixture.item,description:exchangeFixture.item.description.replace("Arturo Omar Rodríguez Macías","Nicholas Billy Williams")},exchangeFixture.slug),undefined);
assert.equal(remaining({...remainingRightsFixtures[1].item,direction:"out"},"tecos"),undefined);
assert.equal(remaining({...remainingRightsFixtures[0].item,description:remainingRightsFixtures[0].item.description.replace("cedió","no cedió")},"algodoneros"),undefined);
assert.equal(remaining({...remainingRightsFixtures[3].item,description:remainingRightsFixtures[3].item.description.replace("(D/D, P,","(D/D, entrenador,")},"piratas"),undefined);
assert.equal(remaining(staffRightsFixture,"conspiradores"),undefined);
assert.ok(lmbAdapter.includes("recoverLmbRemainingRights(item,slug,findLmbClubByName)"));
const {movementCardFilterGroups}=require("../lib/movementHistoryFilters.ts");
assert.deepEqual(movementCardFilterGroups(staffRightsProjected[0]),["staff"]);
assert.deepEqual(movementCardFilterGroups({...staffRightsProjected[0],transferRows:[...staffRightsResult.rows,{name:"Juan Pérez",group:"Jugadores"}]}),["players","staff"]);
assert.deepEqual(movementCardFilterGroups({league:"LMP",label:"Movimientos mixtos",typeIds:["staff","activation"]}),["players","staff"]);
assert.deepEqual(movementCardFilterGroups({league:"LMB",label:"Traspaso o derechos",typeIds:["trade"]}),["players"]);
const staffFilterRow={...staffRightsProjected[0],search:"José Ángel Chávez",groups:movementCardFilterGroups(staffRightsProjected[0])};
assert.equal(filterMovementRows([staffFilterRow],{...defaultMovementFilter,group:"players"}).length,0);
assert.equal(filterMovementRows([staffFilterRow],{...defaultMovementFilter,group:"staff",label:"trade"}).length,1);
assert.equal(filterMovementRows([staffFilterRow],{...defaultMovementFilter,group:"staff",label:"staff"}).length,1);
assert.ok(fs.readFileSync("components/ClubMovementTimeline.tsx","utf8").includes("groups:movementCardFilterGroups(item)"));
console.log("LMB remaining rights and staff group filter: OK");
 
// LMP explicit loans are distinct from definitive rights; preserve both perspectives.
const {explicitLmpLoan}=require("../lib/lmpMovementCardDetails.ts");
const lmpLoanFixtures=[{"slug":"aguilas","club":"Águilas de Mexicali","name":"Luis Santos","other":"Jaguares de Nayarit","dir":"out","description":"Águilas de Mexicali otorga en préstamo para las temporadas 2025-26 y 2026-27 a Luis Santos (IF) al club Jaguares de Nayarit."},{"slug":"naranjeros","club":"Naranjeros de Hermosillo","name":"Jorge Rodríguez","other":"Cañeros de Los Mochis","dir":"out","description":"Naranjeros de Hermosillo otorga en préstamo, exclusivamente para la Temporada 2026-27, al lanzador zurdo Jorge Rodríguez a Cañeros de Los Mochis."},{"slug":"yaquis","club":"Yaquis de Obregón","name":"Miguel Guzmán","other":"Venados de Mazatlán","dir":null,"description":"Yaquis de Cd. Obregón otorga en préstamo, exclusivo para la Temporada 2025-26 a Miguel Guzmán (OF) al club de beisbol Venados de Mazatlán, recibiendo a cambio por el mismo periodo a Alonso Gaitán (OF)."},{"slug":"caneros","club":"Cañeros de Los Mochis","name":"Juan Gamez","other":"Naranjeros de Hermosillo","dir":"out","description":"Cañeros de Los Mochis otorga en préstamo, exclusivamente para la Temporada 2026-27, al lanzador derecho Juan Gamez a Naranjeros de Hermosillo."},{"slug":"mayos","club":"Mayos de Navojoa","name":"Gilberto Vizcarra","other":"Águilas de Mexicali","dir":"in","description":"Águilas de Mexicali otorga en préstamo para la Temporada 2024-25 a Gilberto Vizcarra (C) a Mayos de Navojoa."},{"slug":"algodoneros","club":"Algodoneros de Guasave","name":"Nestor Anguamea","other":"Jaguares de Nayarit","dir":"in","description":"Algodoneros de Guasave recibe los derechos del jugador Nestor Anguamea en calidad de préstamo por la temporada 2026-2027, cedido por los Jaguares de Nayarit."}];
for(const fixture of lmpLoanFixtures){
 const loanResult=explicitLmpLoan(fixture.description,fixture.club);
 assert.ok(loanResult,fixture.slug);
 assert.equal(loanResult.otherClub,fixture.other);
 assert.equal(loanResult.direction,fixture.dir??undefined);
 assert.equal(loanResult.exchange,fixture.dir===null);
 assert.equal(loanResult.rows[0].name,fixture.name);
 assert.equal(loanResult.rows[0].action,fixture.dir==="in"?"Recibido en préstamo":"Cedido en préstamo");
 assert.equal(loanResult.rows.length,fixture.dir===null?2:1);
 const reverse=explicitLmpLoan(fixture.description,fixture.other);
 assert.ok(reverse);
 assert.equal(reverse.otherClub,fixture.club);
 assert.equal(reverse.rows[0].action,fixture.dir==="in"?"Cedido en préstamo":"Recibido en préstamo");
 assert.equal(explicitLmpLoan(fixture.description,"Tigres de Quintana Roo"),null);
 assert.equal(explicitLmpLoan(fixture.description,"Tomateros de Culiacán"),null);
 assert.equal(explicitLmpLoan(fixture.description+" Además, se anuncia otra operación.",""+fixture.club),null);
 const projected=projectMovementCards([{...rights,league:"LMP",description:fixture.description,transfer:loanResult,people:loanResult.rows,transferRows:loanResult.rows}]);
 assert.equal(projected.length,1);
 assert.deepEqual(projected[0].typeIds,["trade"]);
 assert.equal(movementDescription(projected[0]),fixture.description);
}
const lmpReciprocalLoan=explicitLmpLoan(lmpLoanFixtures[2].description,lmpLoanFixtures[2].club);
assert.deepEqual(lmpReciprocalLoan.rows.map(x=>[x.name,x.action]),[["Miguel Guzmán","Cedido en préstamo"],["Alonso Gaitán","Recibido en préstamo"]]);
assert.equal(lmpReciprocalLoan.heading,"INTERCAMBIO EN PRÉSTAMO CON");
assert.equal(explicitLmpLoan(lmpLoanFixtures[0].description.replace("otorga","no otorga"),lmpLoanFixtures[0].club),null);
assert.equal(explicitLmpLoan(lmpLoanFixtures[0].description.replace("Luis Santos","Luis Santos y Juan Pérez"),lmpLoanFixtures[0].club),null);
assert.equal(explicitLmpLoan(lmpLoanFixtures[2].description.replace("Alonso Gaitán","Miguel Guzmán"),lmpLoanFixtures[2].club),null);
assert.equal(explicitLmpLoan("Charros de Jalisco y Jaguares de Nayarit informan el intercambio en vía préstamo de Antonio Alemao Hernández y Omar Sainz.","Charros de Jalisco"),null);
assert.equal(explicitLmpLoan("Naranjeros de Hermosillo ceden los derechos definitivos del jardinero José Cardona a Yaquis de Cd. Obregón, recibiendo a cambio al jugador de cuadro Víctor Mendoza y el jardinero Miguel Guzmán.","Naranjeros de Hermosillo"),null);
assert.ok(fs.readFileSync("components/LmpMovementTimeline.tsx","utf8").includes("explicitLmpLoan(item.description,clubName)"));
console.log("LMP explicit temporary loans: OK");
 
// Corroborated ambiguous loan exchanges: dates and complete statements must match.
const {verifiedLmpLoanExchange}=require("../lib/lmpMovementCardDetails.ts");
const verifiedLoanFixtures=[{"date":"2026-11-05","description":"Charros de Jalisco y Jaguares de Nayarit informan el intercambio en vía préstamo de Antonio Alemao Hernández y Omar Sainz.","from":"Charros de Jalisco","to":"Jaguares de Nayarit","sent":"Antonio Alemao Hernández","received":"Omar Sainz","sentRole":"lanzador zurdo","receivedRole":"lanzador zurdo","sources":["https://www.charrosjalisco.com/noticias/untitled-26","https://jaguaresdenayarit.com/noticias/alemao-hernandez-llega-a-jaguares/"]},{"date":"2026-10-24","description":"Algodoneros de Guasave y Venados de Mazatlán informan el intercambio en préstamo por el resto de la temporada de Orlando Piña y Juan Mora.","from":"Algodoneros de Guasave","to":"Venados de Mazatlán","sent":"Orlando Piña","received":"Juan Mora","sentRole":"jugador de cuadro","receivedRole":"jugador de cuadro","sources":["https://losalgodoneros.com/juan-mora-es-nuevo-algodonero-al-llegar-en-cambio-desde-venados/","https://www.venados.com/venados-da-la-bienvenida-a-orlando-pina-y-anuncia-movimientos-en-su-cuerpo-tecnico/"]}];
for(const fixture of verifiedLoanFixtures){
 const result=verifiedLmpLoanExchange(fixture.description,fixture.date,fixture.from);
 assert.ok(result);
 assert.equal(result.otherClub,fixture.to);
 assert.equal(result.direction,undefined);
 assert.equal(result.exchange,true);
 assert.deepEqual(result.rows.map(x=>[x.name,x.action]),[[fixture.sent,"Cedido en préstamo"],[fixture.received,"Recibido en préstamo"]]);
 assert.deepEqual(result.sources,fixture.sources);
 const reverse=verifiedLmpLoanExchange(fixture.description,fixture.date,fixture.to);
 assert.equal(reverse.otherClub,fixture.from);
 assert.deepEqual(reverse.rows.map(x=>[x.name,x.action]),[[fixture.sent,"Recibido en préstamo"],[fixture.received,"Cedido en préstamo"]]);
 assert.equal(verifiedLmpLoanExchange(fixture.description,"2025-11-05",fixture.from),null);
 assert.equal(verifiedLmpLoanExchange(fixture.description,fixture.date,"Tomateros de Culiacán"),null);
 assert.equal(verifiedLmpLoanExchange(fixture.description.replace(fixture.sent,"Juan Pérez"),fixture.date,fixture.from),null);
 assert.equal(verifiedLmpLoanExchange(fixture.description+" Además, otra operación.",fixture.date,fixture.from),null);
 assert.equal(verifiedLmpLoanExchange(fixture.description.replace(" y "," no y "),fixture.date,fixture.from),null);
 const projected=projectMovementCards([{...rights,league:"LMP",description:fixture.description,transfer:result,people:result.rows,transferRows:result.rows}]);
 assert.equal(projected.length,1);
 assert.deepEqual(projected[0].typeIds,["trade"]);
 assert.equal(movementDescription(projected[0]),fixture.description);
 assert.equal(movementTextParts(fixture.description,result.rows.map(x=>x.name)).filter(x=>x.bold).length,2);
}
assert.ok(fs.readFileSync("components/LmpMovementTimeline.tsx","utf8").includes("verifiedLmpLoanExchange(item.description,item.date,clubName)"));
console.log("LMP corroborated reciprocal loans: OK");
 
// A reciprocal loan with completed activation keeps both categories, not duplicate cards.
const activatedLoanFixture={"date":"2026-11-04","description":"Tomateros de Culiacán y Yaquis de Obregón intercambian vía préstamo a Edgar Torres y Fernando Flores, respectivamente. Siendo activados ambos en los plantillas de los equipos.","from":"Tomateros de Culiacán","to":"Yaquis de Obregón","sent":"Edgar Torres","received":"Fernando Flores","sentRole":"lanzador zurdo","receivedRole":"receptor","sources":["https://editor.lmp.mx/explotan-maderos-yaquis/","https://tomateros.com.mx/es/noticias/con-gran-remontada-culiacan-vence-en-entradas-extras-a-nayarit"]};
const activatedLoan=verifiedLmpLoanExchange(activatedLoanFixture.description,activatedLoanFixture.date,activatedLoanFixture.from);
assert.ok(activatedLoan);
assert.deepEqual(activatedLoan.rows.map(x=>[x.name,x.action]),[["Edgar Torres","Cedido en préstamo"],["Fernando Flores","Recibido en préstamo"]]);
assert.equal(activatedLoan.otherClub,"Yaquis de Obregón");
assert.equal(activatedLoan.direction,undefined);
assert.deepEqual(verifiedLmpLoanExchange(activatedLoanFixture.description,activatedLoanFixture.date,activatedLoanFixture.to).rows.map(x=>x.action),["Recibido en préstamo","Cedido en préstamo"]);
const activatedLoanCard={...rights,league:"LMP",label:"Traspaso o derechos",description:activatedLoanFixture.description,transfer:activatedLoan,people:activatedLoan.rows,transferRows:activatedLoan.rows};
const activatedLoanProjected=projectMovementCards([activatedLoanCard]);
assert.equal(activatedLoanProjected.length,1);
assert.deepEqual(activatedLoanProjected[0].typeIds,["activation","trade"]);
assert.equal(movementDescription(activatedLoanProjected[0]),activatedLoanFixture.description);
assert.equal(movementTextParts(activatedLoanFixture.description,activatedLoan.rows.map(x=>x.name)).filter(x=>x.bold).length,2);
assert.deepEqual(projectMovementCards([{...activatedLoanCard,description:activatedLoanFixture.description.replace("Siendo activados ambos","Pudiendo ser activados ambos")}])[0].typeIds,["trade"]);
assert.deepEqual(projectMovementCards([{...activatedLoanCard,description:activatedLoanFixture.description.replace("Siendo activados ambos","No siendo activados ambos")}])[0].typeIds,["trade"]);
assert.equal(verifiedLmpLoanExchange(activatedLoanFixture.description,"2025-11-04",activatedLoanFixture.from),null);
assert.equal(verifiedLmpLoanExchange(activatedLoanFixture.description,activatedLoanFixture.date,"Charros de Jalisco"),null);
assert.equal(verifiedLmpLoanExchange(activatedLoanFixture.description.replace(", respectivamente",""),activatedLoanFixture.date,activatedLoanFixture.from),null);
assert.ok(fs.readFileSync("components/LmpMovementTimeline.tsx","utf8").includes("const verifiedLoan=!staff?verifiedLmpLoanExchange"));
console.log("LMP reciprocal loan with explicit activation: OK");
 
// Player-for-pick exchanges: the draft selection is not a person.
const {explicitLmpDraftExchange}=require("../lib/lmpMovementCardDetails.ts");
const lmpDraftFixtures=[{"date":"2026-07-01","description":"Naranjeros de Hermosillo ceden los derechos de Gabriel Gutiérrez (C) a Yaquis de Cd. Obregón, recibiendo a cambio el derecho de seleccionar en la tercera ronda del DRAFT 2026 de jugadores nacionales que había otorgado Naranjeros de Hermosillo en el boletín 17/2026.","club":"Naranjeros de Hermosillo","other":"Yaquis de Obregón","name":"Gabriel Gutiérrez","round":"Tercera ronda · Draft 2026","dir":"in"},{"date":"2026-06-30","description":"Naranjeros de Hermosillo ceden el derecho de seleccionar en la tercera ronda del DRAFT 2026 de jugadores nacionales a Yaquis de Cd. Obregón, recibiendo a cambio al receptor Gabriel Gutiérrez.","club":"Naranjeros de Hermosillo","other":"Yaquis de Obregón","name":"Gabriel Gutiérrez","round":"Tercera ronda · Draft 2026","dir":"out"},{"date":"2026-11-25","description":"Venados de Mazatlan informa la cesión de los derechos definitivos del lanzador Demetrio Gutierrez al club de Béisbol Algodoneros de Guasave recibiendo en cambio la primera ronda del draft 2027.","club":"Venados de Mazatlán","other":"Algodoneros de Guasave","name":"Demetrio Gutierrez","round":"Primera ronda · Draft 2027","dir":"in"}];
for(const fixture of lmpDraftFixtures){
 const result=explicitLmpDraftExchange(fixture.description,fixture.club);
 assert.ok(result,fixture.date);
 assert.equal(result.exchange,true);
 assert.equal(result.direction,undefined);
 assert.equal(result.otherClub,fixture.other);
 assert.deepEqual(result.rows.map(p=>[p.name,p.action]),[[fixture.name,fixture.dir==="out"?"Derechos recibidos":"Derechos cedidos"]]);
 assert.equal(result.draftSelection.label,fixture.round);
 assert.equal(result.draftSelection.direction,fixture.dir);
 assert.equal(result.draftSelection.detail,fixture.club==="Naranjeros de Hermosillo"?"Jugadores nacionales":undefined);
 const reverse=explicitLmpDraftExchange(fixture.description,fixture.other);
 assert.equal(reverse.otherClub,fixture.club);
 assert.equal(reverse.draftSelection.direction,fixture.dir==="out"?"in":"out");
 assert.equal(reverse.rows[0].action,fixture.dir==="out"?"Derechos cedidos":"Derechos recibidos");
 assert.equal(explicitLmpDraftExchange(fixture.description,"Tomateros de Culiacán"),null);
 assert.equal(explicitLmpDraftExchange(fixture.description+" Además, otra operación.",fixture.club),null);
 const projected=projectMovementCards([{...rights,league:"LMP",description:fixture.description,transfer:result,people:result.rows,transferRows:result.rows}]);
 assert.equal(projected.length,1);
 assert.deepEqual(projected[0].typeIds,["trade"]);
 assert.equal(projected[0].transfer.draftSelection.label,fixture.round);
 assert.equal(movementDescription(projected[0]),fixture.description);
 assert.equal(projected[0].people.length,1);
}
assert.equal(explicitLmpDraftExchange(lmpDraftFixtures[0].description.replace("que había otorgado Naranjeros de Hermosillo","que había otorgado Charros de Jalisco"),"Naranjeros de Hermosillo"),null);
assert.equal(explicitLmpDraftExchange(lmpDraftFixtures[2].description.replace("informa la cesión","no informa la cesión"),"Venados de Mazatlán"),null);
assert.equal(explicitLmpDraftExchange(lmpDraftFixtures[2].description.replace("Demetrio Gutierrez","Demetrio Gutierrez y Juan Pérez"),"Venados de Mazatlán"),null);
assert.equal(explicitLmpDraftExchange(lmpLoanFixtures[0].description,lmpLoanFixtures[0].club),null);
assert.ok(fs.readFileSync("components/LmpMovementTimeline.tsx","utf8").includes("explicitLmpDraftExchange(item.description,clubName)"));
assert.ok(fs.readFileSync("components/MovementPeopleDetails.tsx","utf8").includes("data-movement-draft-selection={draftSelection.label}"));
console.log("LMP player-for-draft-selection exchanges: OK");
 
// Explicit returns: prior loan corroboration, club return without inferred rights, and league pool.
const {explicitLmpReturn}=require("../lib/lmpMovementCardDetails.ts");
const lmpReturnFixtures=[{"date":"2026-08-31","description":"Jaguares de Nayarit devuelve al jugador de cuadro Luis Santos a Águilas de Mexicali","name":"Luis Santos","other":"Águilas de Mexicali","action":"Devuelto tras préstamo"},{"date":"2026-08-25","description":"Jaguares de Nayarit devuelve a la BOLSA DE LA LIGA a Aarón Ramírez (PD).","name":"Aarón Ramírez","other":null,"action":"Devuelto a la Bolsa de la Liga"},{"date":"2026-07-17","description":"Jaguares de Nayarit devuelve al receptor Heber Villalobos a Algodoneros de Guasave.","name":"Heber Villalobos","other":"Algodoneros de Guasave","action":"Devuelto a otro club"}];
const lmpReturnPriorLoan={"date":"2025-12-11","description":"Águilas de Mexicali otorga en préstamo para las temporadas 2025-26 y 2026-27 a Luis Santos (IF) al club Jaguares de Nayarit."};
assert.equal(explicitLmpLoan(lmpReturnPriorLoan.description,"Jaguares de Nayarit").otherClub,"Águilas de Mexicali");
for(const fixture of lmpReturnFixtures){
 const returned=explicitLmpReturn(fixture.description,fixture.date,"Jaguares de Nayarit");
 assert.ok(returned,fixture.name);
 assert.equal(returned.direction,"out");
 assert.equal(returned.otherClub,fixture.other??undefined);
 assert.equal(returned.pool,!fixture.other);
 assert.equal(returned.priorLoan,fixture.name==="Luis Santos");
 assert.deepEqual(returned.rows.map(row=>[row.name,row.action]),[[fixture.name,fixture.action]]);
 if(fixture.other){
  const reverse=explicitLmpReturn(fixture.description,fixture.date,fixture.other);
  assert.equal(reverse.direction,"in");
  assert.equal(reverse.otherClub,"Jaguares de Nayarit");
  assert.equal(reverse.rows[0].action,fixture.name==="Luis Santos"?"Recibido de vuelta tras préstamo":"Recibido por devolución");
 }else assert.equal(returned.heading,"");
 assert.equal(explicitLmpReturn(fixture.description,fixture.date,"Tomateros de Culiacán"),null);
 assert.equal(explicitLmpReturn(fixture.description.replace("devuelve","no devuelve"),fixture.date,"Jaguares de Nayarit"),null);
 assert.equal(explicitLmpReturn(fixture.description+" Además, otra operación.",fixture.date,"Jaguares de Nayarit"),null);
 const projected=projectMovementCards([{...rights,league:"LMP",label:returned.pool?"Actualización de plantilla":"Traspaso o derechos",description:fixture.description,player:fixture.name,transfer:returned.pool?undefined:returned,people:returned.rows,detailRows:returned.pool?returned.rows:undefined,transferRows:returned.pool?undefined:returned.rows}]);
 assert.equal(projected.length,1);
 assert.deepEqual(projected[0].typeIds,[returned.pool?"roster-update":"trade"]);
 assert.deepEqual(movementCardFilterGroups(projected[0]),["players"]);
 assert.equal(movementDescription(projected[0]),fixture.description);
 assert.equal(movementTextParts(fixture.description,returned.rows.map(x=>x.name)).filter(x=>x.bold).length,1);
}
assert.equal(explicitLmpReturn(lmpReturnFixtures[0].description,"2026-09-01","Jaguares de Nayarit").priorLoan,false);
assert.equal(explicitLmpReturn("Jaguares de Nayarit devuelve al entrenador Juan Pérez a Águilas de Mexicali.","2026-08-31","Jaguares de Nayarit"),null);
assert.equal(explicitLmpReturn("Jaguares de Nayarit devuelve al receptor Juan Pérez a Jaguares de Nayarit.","2026-08-31","Jaguares de Nayarit"),null);
assert.ok(fs.readFileSync("components/LmpMovementTimeline.tsx","utf8").includes("explicitLmpReturn(item.description,item.date,clubName)"));
assert.ok(fs.readFileSync("components/ClubMovementCard.tsx","utf8").includes("!transfer&&item.detailRows?.length"));
console.log("LMP club and league pool returns: OK");
 
const {explicitLmpTechnicalNotice}=require("../lib/lmpMovementCardDetails.ts");
const technicalNotices=[{"club":"Yaquis de Obregón","date":"2026-12-03","description":"Yaquis de Obregón informa la activación de Luis Carlos Rivera como manager; regresando como entrenador de banca Sergio Omar Gastélum.","names":["Luis Carlos Rivera","Sergio Omar Gastélum"],"unclassified":[]},{"club":"Mayos de Navojoa","date":"2026-12-01","description":"Mayos de Navojoa informa la baja del Mánager Miguel Tejada y de Anderson Hernández. Activando en su lugar, como Mánager a Fred Ocasio, como entrenador de tercera base a Erick Sandoval, y como entrenador de primera base a Mario Iván Santana.","names":["Miguel Tejada","Fred Ocasio","Erick Sandoval","Mario Iván Santana"],"unclassified":["Anderson Hernández"]}];
for(const fixture of technicalNotices){
 const result=explicitLmpTechnicalNotice(fixture.description,fixture.club);
 assert.ok(result,fixture.club);
 assert.deepEqual(result.rows.map(x=>x.name),fixture.names);
 assert.ok(result.rows.every(x=>x.group==="Cuerpo técnico"&&x.role));
 assert.deepEqual(result.unclassifiedNames,fixture.unclassified);
 const projected=projectMovementCards([{key:fixture.date,league:"LMP",club:fixture.club,date:fixture.date,label:"Cuerpo técnico",description:fixture.description,people:result.rows,detailRows:result.rows,nameAliases:result.unclassifiedNames,links:[],officialRegister:true}]);
 assert.equal(projected.length,1);
 assert.deepEqual(projected[0].typeIds,["staff"]);
 assert.deepEqual(movementCardFilterGroups(projected[0]),["staff"]);
 assert.equal(movementDescription(projected[0]),fixture.description);
 assert.equal(explicitLmpTechnicalNotice(fixture.description,"Tomateros de Culiacán"),null);
 assert.equal(explicitLmpTechnicalNotice(fixture.description+" Además, activa al lanzador Juan Pérez.",fixture.club),null);
 assert.equal(explicitLmpTechnicalNotice(fixture.description.replace("informa","no informa"),fixture.club),null);
}
assert.equal(explicitLmpTechnicalNotice("Yaquis de Obregón activa al lanzador Juan Pérez por decisión del manager.","Yaquis de Obregón"),null);
assert.equal(explicitLmpTechnicalNotice("Jaguares de Nayarit informa la activación de José Miranda, desactivando en su lugar a Obed Balderas. Además, informa la baja del entrenador de pitcheo Miguel Ángel López, dando de alta a Keone Kela.","Jaguares de Nayarit"),null);

const recentStaffNotices=[
 {club:"Tomateros de Culiacán",description:"Tomateros de Culiacán informa la alta como manager de Juan Gabriel Castro; de igual forma, Robinson Cancel pasa a ser entrenador de banca de nueva cuenta.",names:["Juan Gabriel Castro","Robinson Cancel"],roles:["mánager","entrenador de banca"],actions:["Nombramiento","Regreso"]},
 {club:"Venados de Mazatlán",description:"Venados de Mazatlán informa la alta como manager a Roberto Vizcarra; además del entrenador de pitcheo Martín Enriquez. De igual forma, Rafy Valenzuela pasa a ser entrenador de banca y Alfredo Meza, entrenador de catcheo.",names:["Roberto Vizcarra","Martín Enriquez","Rafy Valenzuela","Alfredo Meza"],roles:["mánager","entrenador de pitcheo","entrenador de banca","entrenador de catcheo"],actions:["Nombramiento","Nombramiento","Reasignación","Reasignación"]}
];
for(const fixture of recentStaffNotices){
 const result=explicitLmpTechnicalNotice(fixture.description,fixture.club);
 assert.ok(result,fixture.club);
 assert.deepEqual(result.rows.map(x=>x.name),fixture.names);
 assert.deepEqual(result.rows.map(x=>x.role),fixture.roles);
 assert.deepEqual(result.rows.map(x=>x.action),fixture.actions);
 assert.ok(result.rows.every(x=>x.group==="Cuerpo técnico"));
 assert.deepEqual(result.unclassifiedNames,[]);
 const projected=projectMovementCards([{key:"2026-12-05",league:"LMP",club:fixture.club,date:"2026-12-05",label:"Cuerpo técnico",description:fixture.description,people:result.rows,detailRows:result.rows,links:[],officialRegister:true}]);
 assert.equal(projected.length,1);
 assert.deepEqual(projected[0].typeIds,["staff"]);
 assert.deepEqual(movementCardFilterGroups(projected[0]),["staff"]);
 assert.equal(movementDescription(projected[0]),fixture.description);
 assert.equal(explicitLmpTechnicalNotice(fixture.description,"Águilas de Mexicali"),null);
 assert.equal(explicitLmpTechnicalNotice(fixture.description+" Además, activa al lanzador Juan Pérez.",fixture.club),null);
 assert.equal(explicitLmpTechnicalNotice(fixture.description.replace("informa","no informa"),fixture.club),null);
 assert.ok(explicitLmpTechnicalNotice(fixture.description.replaceAll("entrenador","coach"),fixture.club));
}
console.log("LMP December 5 explicit multi-person technical appointments: OK");
const {parseLmpCaptureRecords}=require("../lib/lmpCaptureRecords.ts");
const originalLmpRaw={response:{movements:[{transactionDate:"2026-12-03",description:"  El club da de alta al coach Juan Pérez.  "},{transactionDate:"2026-12-03",description:"Otra operación."}]}};
assert.deepEqual(parseLmpCaptureRecords(originalLmpRaw),[{date:"2026-12-03",description:"El club da de alta al coach Juan Pérez."},{date:"2026-12-03",description:"Otra operación."}]);
for(const bad of [null,{}, {response:{movements:[]}}, {response:{movements:[{transactionDate:"2026-02-30",description:"Texto"}]}}, {response:{movements:[{transactionDate:"2026-12-03",description:" "}]}}])assert.equal(parseLmpCaptureRecords(bad),null);
assert.ok(fs.readFileSync("app/api/history/lmp/[club]/route.ts","utf8").includes("parseLmpCaptureRecords(await response.json())"));
console.log("LMP recent technical notices and raw capture validation: OK");

const {projectVerifiedMlbTrades}=require("../lib/mlbVerifiedTradePresentation.ts");
const mlbVerifiedRow=(key,club,player,role,dir=null,counter=null)=>({key,date:key.slice(-10),label:"Intercambio",description:club+" registró un intercambio relacionado con "+player+" ("+role+").",player,tradeDirection:dir,tradeCounterpart:counter,isConfirmedSigning:false,isConfirmedWaiverClaim:false,isConfirmedRelease:false});
const casesMlbVerified=[
 ["951271-2026-11-27","Arizona Diamondbacks","Tim Tawa","primera base","sent","Pittsburgh Pirates"],
 ["950804-2026-11-20","Arizona Diamondbacks","Johan Oviedo","lanzador derecho","received","Boston Red Sox"],
 ["950804-2026-11-20","Boston Red Sox","Johan Oviedo","lanzador derecho","sent","Arizona Diamondbacks"],
 ["950463-2026-11-17","Baltimore Orioles","Josiah Romeo","lanzador derecho","received","Athletics"],
 ["951608-2026-12-01","Boston Red Sox","Ryan Lynch","lanzador derecho","received","San Diego Padres"],
 ["951608-2026-12-01","Boston Red Sox","Kannon Kemp","lanzador derecho","received","San Diego Padres"],
 ["951608-2026-12-01","Boston Red Sox","Alex Conover","jardinero","received","San Diego Padres"],
 ["950612-2026-11-18","Boston Red Sox","Angel Roa","lanzador derecho","sent","Tampa Bay Rays"],
 ["950348-2026-11-17","Boston Red Sox","Kenya Huggins","lanzador derecho","received","Athletics"],
 ["950357-2026-11-17","Boston Red Sox","Jack Pineda","campocorto","received","Kansas City Royals"],
 ["947930-2026-11-03","Boston Red Sox","Juan García","lanzador derecho","received","St. Louis Cardinals"],
 ["947273-2026-10-29","Boston Red Sox","Nate Eaton","jardinero izquierdo","sent","Athletics"],
 ["951537-2026-12-01","Colorado Rockies","Garrett Brewer","lanzador zurdo","sent","Chicago White Sox"],
 ["951537-2026-12-01","Chicago White Sox","Garrett Brewer","lanzador zurdo","received","Colorado Rockies"],
 ["951537-2026-12-01","Colorado Rockies","Rikuu Nishida","jardinero derecho","received","Chicago White Sox"],
 ["951537-2026-12-01","Chicago White Sox","Rikuu Nishida","jardinero derecho","sent","Colorado Rockies"],
 ["950779-2026-11-20","Chicago White Sox","Jordan Leasure","lanzador derecho","sent","Philadelphia Phillies"],
 ["950779-2026-11-20","Philadelphia Phillies","Jordan Leasure","lanzador derecho","received","Chicago White Sox"],
 ["950779-2026-11-20","Chicago White Sox","Christian Coppola","lanzador derecho","received","Philadelphia Phillies"],
 ["950779-2026-11-20","Philadelphia Phillies","Christian Coppola","lanzador derecho","sent","Chicago White Sox"],
 ["950733-2026-11-19","Chicago White Sox","Luis Castillo","lanzador derecho","sent","Colorado Rockies"],
 ["950733-2026-11-19","Chicago White Sox","Davis Martin","lanzador derecho","sent","Colorado Rockies"],
 ["950733-2026-11-19","Colorado Rockies","Luis Castillo","lanzador derecho","received","Chicago White Sox"],
 ["950733-2026-11-19","Colorado Rockies","Davis Martin","lanzador derecho","received","Chicago White Sox"],
 ["950733-2026-11-19","Chicago White Sox","Sean Sullivan","lanzador zurdo","received","Colorado Rockies"],
 ["950733-2026-11-19","Chicago White Sox","Douglas Veliz","receptor","received","Colorado Rockies"],
 ["950733-2026-11-19","Colorado Rockies","Sean Sullivan","lanzador zurdo","sent","Chicago White Sox"],
 ["950733-2026-11-19","Colorado Rockies","Douglas Veliz","receptor","sent","Chicago White Sox"],
 ["951611-2026-12-01","Colorado Rockies","Jeff Criswell","lanzador derecho","sent","Houston Astros"],
 ["951611-2026-12-01","Houston Astros","Jeff Criswell","lanzador derecho","received","Colorado Rockies"],
 ["951611-2026-12-01","Colorado Rockies","Charlie Weber","lanzador derecho","received","Houston Astros"],
 ["951611-2026-12-01","Houston Astros","Charlie Weber","lanzador derecho","sent","Colorado Rockies"],
 ["951634-2026-12-01","Milwaukee Brewers","Garrett Stallings","lanzador derecho","sent","Houston Astros"],
 ["951634-2026-12-01","Houston Astros","Garrett Stallings","lanzador derecho","received","Milwaukee Brewers"],
 ["951634-2026-12-01","Milwaukee Brewers","Luis De Leon","receptor","received","Houston Astros"],
 ["951634-2026-12-01","Houston Astros","Luis De Leon","receptor","sent","Milwaukee Brewers"],
 ["951525-2026-12-01","Pittsburgh Pirates","Jack Brannigan","campocorto","sent","Kansas City Royals"],
 ["951525-2026-12-01","Kansas City Royals","Jack Brannigan","campocorto","received","Pittsburgh Pirates"],
 ["951525-2026-12-01","Pittsburgh Pirates","Nolan Hoffman","lanzador derecho","received","Kansas City Royals"],
 ["951525-2026-12-01","Kansas City Royals","Nolan Hoffman","lanzador derecho","sent","Pittsburgh Pirates"],
 ["950608-2026-11-18","Seattle Mariners","Bryce Miller","lanzador derecho","sent","Kansas City Royals"],
 ["950608-2026-11-18","Kansas City Royals","Bryce Miller","lanzador derecho","received","Seattle Mariners"],
 ["950608-2026-11-18","Seattle Mariners","Logan Evans","lanzador derecho","sent","Kansas City Royals"],
 ["950608-2026-11-18","Kansas City Royals","Logan Evans","lanzador derecho","received","Seattle Mariners"],
 ["950608-2026-11-18","Seattle Mariners","José A. Ferrer","lanzador zurdo","sent","Kansas City Royals"],
 ["950608-2026-11-18","Kansas City Royals","José A. Ferrer","lanzador zurdo","received","Seattle Mariners"],
 ["950608-2026-11-18","Seattle Mariners","Maikel Garcia","tercera base","received","Kansas City Royals"],
 ["950608-2026-11-18","Kansas City Royals","Maikel Garcia","tercera base","sent","Seattle Mariners"],
 ["950608-2026-11-18","Seattle Mariners","L.P. Langevin","lanzador derecho","received","Kansas City Royals"],
 ["950608-2026-11-18","Kansas City Royals","L.P. Langevin","lanzador derecho","sent","Seattle Mariners"],
 ["950608-2026-11-18","Seattle Mariners","James McArthur","lanzador derecho","received","Kansas City Royals"],
 ["950608-2026-11-18","Kansas City Royals","James McArthur","lanzador derecho","sent","Seattle Mariners"],
 ["950798-2026-11-20","Minnesota Twins","Royce Lewis","primera base","sent","Los Angeles Dodgers"],
 ["950798-2026-11-20","Los Angeles Dodgers","Royce Lewis","primera base","received","Minnesota Twins"],
 ["950798-2026-11-20","Minnesota Twins","Bobby Miller","lanzador derecho","received","Los Angeles Dodgers"],
 ["950798-2026-11-20","Los Angeles Dodgers","Bobby Miller","lanzador derecho","sent","Minnesota Twins"],
 ["950798-2026-11-20","Minnesota Twins","Francisco Espinoza","receptor","received","Los Angeles Dodgers"],
 ["950798-2026-11-20","Los Angeles Dodgers","Francisco Espinoza","receptor","sent","Minnesota Twins"],
 ["950283-2026-11-15","San Francisco Giants","Ryan Walker","lanzador derecho","sent","Milwaukee Brewers"],
 ["950283-2026-11-15","Milwaukee Brewers","Ryan Walker","lanzador derecho","received","San Francisco Giants"],
 ["950283-2026-11-15","San Francisco Giants","Blake Holub","lanzador derecho","received","Milwaukee Brewers"],
 ["950283-2026-11-15","Milwaukee Brewers","Blake Holub","lanzador derecho","sent","San Francisco Giants"],
 ["950283-2026-11-15","San Francisco Giants","Gavin Perry","lanzador derecho","received","Milwaukee Brewers"],
 ["950283-2026-11-15","Milwaukee Brewers","Gavin Perry","lanzador derecho","sent","San Francisco Giants"],
 ["951468-2026-11-30","New York Yankees","José Caballero","campocorto","sent","Seattle Mariners"],
 ["951468-2026-11-30","Seattle Mariners","José Caballero","campocorto","received","New York Yankees"],
 ["951468-2026-11-30","New York Yankees","Michael Rucker","lanzador derecho","received","Seattle Mariners"],
 ["951468-2026-11-30","Seattle Mariners","Michael Rucker","lanzador derecho","sent","New York Yankees"],
 ["951468-2026-11-30","New York Yankees","Nathan Taylor","lanzador derecho","received","Seattle Mariners"],
 ["951468-2026-11-30","Seattle Mariners","Nathan Taylor","lanzador derecho","sent","New York Yankees"],
 ["951607-2026-12-01","San Francisco Giants","Carson Seymour","lanzador derecho","sent","Toronto Blue Jays"],
 ["951607-2026-12-01","Toronto Blue Jays","Carson Seymour","lanzador derecho","received","San Francisco Giants"],
 ["951607-2026-12-01","San Francisco Giants","Brendan Cellucci","lanzador zurdo","received","Toronto Blue Jays"],
 ["951607-2026-12-01","Toronto Blue Jays","Brendan Cellucci","lanzador zurdo","sent","San Francisco Giants"],
 ["950791-2026-11-20","San Francisco Giants","Christian Koss","campocorto","sent","Tampa Bay Rays"],
 ["950791-2026-11-20","Tampa Bay Rays","Christian Koss","campocorto","received","San Francisco Giants"],
 ["950791-2026-11-20","San Francisco Giants","Cole Stokes","lanzador derecho","received","Tampa Bay Rays"],
 ["950791-2026-11-20","Tampa Bay Rays","Cole Stokes","lanzador derecho","sent","San Francisco Giants"],
 ["949789-2026-11-06","Washington Nationals","Robert Cranz","lanzador derecho","sent","San Francisco Giants"],
 ["949789-2026-11-06","San Francisco Giants","Robert Cranz","lanzador derecho","received","Washington Nationals"],
 ["949789-2026-11-06","Washington Nationals","Reiver Sanmartin","lanzador zurdo","received","San Francisco Giants"],
 ["949789-2026-11-06","San Francisco Giants","Reiver Sanmartin","lanzador zurdo","sent","Washington Nationals"],
 ["947637-2026-11-01","San Francisco Giants","Nate Furman","segunda base","sent","Washington Nationals"],
 ["947637-2026-11-01","Washington Nationals","Nate Furman","segunda base","received","San Francisco Giants"],
 ["947637-2026-11-01","San Francisco Giants","Tony Neubeck","lanzador zurdo","received","Washington Nationals"],
 ["947637-2026-11-01","Washington Nationals","Tony Neubeck","lanzador zurdo","sent","San Francisco Giants"]
];
for(const [key,club,player,role,dir,other] of casesMlbVerified){
 const row=mlbVerifiedRow(key,club,player,role),p=projectVerifiedMlbTrades([row],club)[0];
 assert.equal(p.tradeDirection,dir);assert.equal(p.tradeCounterpart,other);assert.ok(p.verifiedTradeSource);assert.equal(row.tradeDirection,null);
 assert.equal(projectVerifiedMlbTrades([{...row,key:"different"}],club)[0].tradeDirection,null);
 assert.equal(projectVerifiedMlbTrades([{...row,description:row.description+" changed"}],club)[0].tradeDirection,null);
 assert.equal(projectVerifiedMlbTrades([{...row,tradeDirection:dir==="sent"?"received":"sent"}],club)[0].verifiedTradeSource,undefined);
 const composite={...row,key:key+"|"+JSON.stringify([row.date,row.label,row.player,row.description])};
 assert.equal(projectVerifiedMlbTrades([composite],club)[0].tradeDirection,dir);
}
for(const club of ["Arizona Diamondbacks","Boston Red Sox"]){
 const key="950804-2026-11-20",l=mlbVerifiedRow(key,club,"Luke Dotson","lanzador zurdo"),j=mlbVerifiedRow(key,club,"Johan Oviedo","lanzador derecho");
 const generic={...l,player:null,description:club+" registró un intercambio relacionado con Luke Dotson and Future Considerations (lanzador zurdo)."};
 const historical={...generic,key:key+"|"+JSON.stringify([generic.date,generic.label,"",generic.description])};
 const out=projectVerifiedMlbTrades([generic,l,historical,j],club);assert.equal(out.length,2);assert.ok(out.find(r=>r.player==="Luke Dotson").description.includes("compensación económica"));assert.equal(generic.player,null);
 assert.equal(projectVerifiedMlbTrades([generic,l],club).length,2);
 assert.equal(projectVerifiedMlbTrades([{...generic,key:"unrelated"},l,j],club).length,3);
}
console.log("MLB verified reciprocal trade presentation and non-player consideration: OK");

const {parseMlbRawTransactions,validateMlbRawTransactions,inspectMlbRawTransactions}=require("../lib/mlbRawTransactions.ts");
const rawMlbFixture={id:123456,date:"2026-11-19",effectiveDate:"2026-11-20",description:"  Club A traded RHP Juan Pérez to Club B for LHP José García and cash.  ",typeCode:"TE",typeDesc:"Trade",person:{id:123,fullName:"José García"},fromTeam:null,toTeam:{id:109,name:"Arizona Diamondbacks"},unused:"not exposed"};
const rawMlbResult=parseMlbRawTransactions({transactions:[rawMlbFixture,rawMlbFixture,{id:123456,date:"2026-11-20",description:"Future considerations",person:null}]});
assert.equal(rawMlbResult.length,3);
assert.deepEqual(rawMlbResult[0],{id:123456,date:"2026-11-20",sourceDate:"2026-11-19",effectiveDate:"2026-11-20",description:rawMlbFixture.description,typeCode:"TE",typeDesc:"Trade",person:{id:123,name:"José García"},fromTeam:null,toTeam:{id:109,name:"Arizona Diamondbacks"}});
assert.deepEqual(rawMlbResult[0],rawMlbResult[1]);assert.equal(rawMlbResult[2].person,null);assert.equal(rawMlbResult[2].typeCode,null);
assert.deepEqual(parseMlbRawTransactions({transactions:[]}),[]);
for(const malformed of [null,{}, {transactions:null},{transactions:[null]},{transactions:[{...rawMlbFixture,id:0}]},{transactions:[{...rawMlbFixture,date:"2026-02-30"}]},{transactions:[{...rawMlbFixture,effectiveDate:"2026-02-30"}]},{transactions:[{...rawMlbFixture,description:" "}]},{transactions:[{...rawMlbFixture,person:{id:"123"}}]},{transactions:[{...rawMlbFixture,fromTeam:{id:0}}]},{transactions:[rawMlbFixture,{}]}])assert.equal(parseMlbRawTransactions(malformed),null);
const rawMlbRoute=fs.readFileSync("app/api/history/mlb-raw/[club]/route.ts","utf8");
assert.ok(rawMlbRoute.includes("inspectMlbRawTransactions(await response.json())")&&rawMlbRoute.includes("getMlbClub(Number(club))")&&rawMlbRoute.includes("AbortSignal.timeout(12000)")&&rawMlbRoute.includes("Cache-Control")&&rawMlbRoute.includes("503"));
console.log("MLB original transaction evidence validation: OK");

assert.deepEqual(validateMlbRawTransactions({transactions:[rawMlbFixture,{...rawMlbFixture,effectiveDate:"2026-02-30"}]}),{records:null,issue:{index:1,field:"effectiveDate"}});
assert.deepEqual(validateMlbRawTransactions({transactions:[{...rawMlbFixture,person:{id:"123"}}]}),{records:null,issue:{index:0,field:"person"}});
assert.equal(validateMlbRawTransactions({transactions:[rawMlbFixture]}).issue,null);
console.log("MLB raw evidence rejection diagnostics: OK");

const noDescription={...rawMlbFixture};delete noDescription.description;
const partialMlb=inspectMlbRawTransactions({transactions:[rawMlbFixture,{...rawMlbFixture,id:123457,description:null},rawMlbFixture,{...rawMlbFixture,description:"  "},noDescription,{...rawMlbFixture,description:42}]});
assert.equal(partialMlb.coverage,"partial");assert.equal(partialMlb.receivedCount,6);assert.equal(partialMlb.records.length,2);
assert.deepEqual(partialMlb.records[0],partialMlb.records[1]);assert.deepEqual(partialMlb.rejectedRecords.map(r=>[r.index,r.reason]),[[1,"null"],[3,"blank"],[4,"missing"],[5,"invalid_type"]]);
assert.equal(partialMlb.rejectedRecords[0].id,123457);assert.equal(partialMlb.rejectedRecords[0].typeCode,"TE");assert.equal(partialMlb.rejectedRecords[0].person.name,"José García");
assert.ok(!("description" in partialMlb.rejectedRecords[0]));assert.deepEqual(partialMlb.issue,{index:1,field:"description"});
assert.equal(inspectMlbRawTransactions({transactions:[null]}).coverage,"unavailable");assert.equal(inspectMlbRawTransactions(null).receivedCount,null);assert.equal(inspectMlbRawTransactions({transactions:[]}).coverage,"complete");
assert.equal(inspectMlbRawTransactions({transactions:[rawMlbFixture]}).coverage,"complete");
assert.equal(parseMlbRawTransactions({transactions:[rawMlbFixture,noDescription]}),null);
assert.ok(rawMlbRoute.includes('status:coverage==="complete"?200:503'));
console.log("MLB partial raw evidence isolation: OK");

const {classifyMlbConsiderations,mlbConsiderationNotes}=require("../lib/mlbTradeConsiderations.ts");
const considerationClubs=require("../lib/mlbClubDirectory.ts").MLB_CLUBS;
const makeConsideration=(description,from,to,person)=>({typeCode:"TR",typeDesc:"Trade",description,person,fromTeam:{id:from,name:considerationClubs.find(c=>c.id===from).name},toTeam:{id:to,name:considerationClubs.find(c=>c.id===to).name}});
const cashFixtures=[
 ["Boston Red Sox traded SS Tsung-Che Cheng to Detroit Tigers for cash.",111,116,"Tsung-Che Cheng"],
 ["Washington Nationals traded RHP Braxton Roxby to Chicago Cubs for cash.",120,112,"Braxton Roxby"],
 ["Toronto Blue Jays traded RHP Chase Lee to Colorado Rockies for cash.",141,115,"Chase Lee"],
 ["Detroit Tigers traded 3B Jace Jung to Los Angeles Angels for cash.",116,108,"Jace Jung"],
 ["Tampa Bay Rays traded RHP Evan Reifert to Houston Astros for cash.",139,117,"Evan Reifert"]
];
for(const [description,from,to,name] of cashFixtures)for(const clubId of [from,to]){
 const playerEvidence=classifyMlbConsiderations(makeConsideration(description,from,to,{id:1,fullName:name}),clubId,considerationClubs,true);
 const cashEvidence=classifyMlbConsiderations(makeConsideration(description,to,from,null),clubId,considerationClubs,false);
 assert.deepEqual(playerEvidence,{sourceDescription:description,terms:[{kind:"cash",fromTeamId:to,toTeamId:from}]});
 assert.deepEqual(cashEvidence,playerEvidence);
 assert.equal(classifyMlbConsiderations(makeConsideration(description,from,to,null),clubId,considerationClubs,false),undefined);
}
const futureDesc="Arizona Diamondbacks traded LHP Luke Dotson and Future Considerations to Boston Red Sox for RHP Johan Oviedo.";
const futureEvidence=classifyMlbConsiderations(makeConsideration(futureDesc,109,111,null),109,considerationClubs,false);
assert.deepEqual(futureEvidence.terms,[{kind:"future",fromTeamId:109,toTeamId:111}]);
assert.deepEqual(classifyMlbConsiderations(makeConsideration(futureDesc,111,109,{id:670912,fullName:"Johan Oviedo"}),111,considerationClubs,true),futureEvidence);
const curleyDesc="Arizona Diamondbacks traded RHP Brian Curley to St. Louis Cardinals. Player named later in the Lars Nootbaar trade.";
const curleyEvidence=classifyMlbConsiderations(makeConsideration(curleyDesc,109,138,{id:826536,fullName:"Brian Curley"}),138,considerationClubs,true);
assert.deepEqual(curleyEvidence.terms,[{kind:"named_later",fromTeamId:109,toTeamId:138}]);
assert.equal(classifyMlbConsiderations(makeConsideration(curleyDesc,109,138,null),138,considerationClubs,false),undefined);
for(const [phrase,kind] of [["a player to be named later","ptbnl"],["a player to be named later or cash considerations","ptbnl_or_cash"],["cash considerations or a player to be named later","ptbnl_or_cash"],["future considerations","future"]]){
 const description="Arizona Diamondbacks traded RHP Example Player to Boston Red Sox for "+phrase+".";
 const evidence=classifyMlbConsiderations(makeConsideration(description,109,111,{id:1,fullName:"Example Player"}),109,considerationClubs,true);
 assert.deepEqual(evidence.terms,[{kind,fromTeamId:111,toTeamId:109}]);
}
assert.equal(classifyMlbConsiderations({...makeConsideration(futureDesc,109,111,null),typeDesc:"Transfer"},109,considerationClubs,false),undefined);
assert.equal(classifyMlbConsiderations(makeConsideration(futureDesc,109,111,{id:1,fullName:"Luke Dotson"}),109,considerationClubs,false),undefined);
assert.equal(classifyMlbConsiderations(makeConsideration(futureDesc,109,111,null),138,considerationClubs,false),undefined);
assert.equal(classifyMlbConsiderations(makeConsideration("Arizona Diamondbacks traded RHP Example Player to Boston Red Sox for cash only if approved.",109,111,{id:1,fullName:"Example Player"}),109,considerationClubs,true),undefined);
const curleyPresentation={...mlbVerifiedRow("947254-2026-10-01","Arizona Diamondbacks","Brian Curley","lanzador derecho","sent","St. Louis Cardinals"),tradeConsiderations:curleyEvidence};
assert.ok(projectVerifiedMlbTrades([curleyPresentation],"Arizona Diamondbacks")[0].description.includes("designado posteriormente"));
assert.ok(!curleyPresentation.description.includes("designado posteriormente"));
const futureStandalone={...mlbVerifiedRow("123456-2026-11-20","Arizona Diamondbacks","Luke Dotson","lanzador zurdo"),player:null,description:"Arizona Diamondbacks registró un intercambio relacionado con Luke Dotson and Future Considerations.",tradeConsiderations:futureEvidence};
const futureProjected=projectVerifiedMlbTrades([futureStandalone],"Arizona Diamondbacks")[0];
assert.equal(futureProjected.player,null);assert.ok(futureProjected.description.includes("Contraprestaciones futuras"));assert.ok(!futureProjected.description.includes("Luke Dotson"));assert.ok(!futureProjected.description.includes("Future Considerations"));
const cashExisting={...mlbVerifiedRow("947670-2026-11-02","Tampa Bay Rays","Evan Reifert","lanzador derecho"),description:"Tampa Bay Rays intercambió a Evan Reifert (lanzador derecho) con Houston Astros a cambio de dinero.",tradeConsiderations:classifyMlbConsiderations(makeConsideration(cashFixtures[4][0],139,117,{id:1,fullName:"Evan Reifert"}),139,considerationClubs,true)};
assert.equal(projectVerifiedMlbTrades([cashExisting],"Tampa Bay Rays")[0].description,cashExisting.description);
assert.equal(mlbConsiderationNotes(futureEvidence,considerationClubs,138).length,0);
console.log("MLB non-person consideration evidence and presentation: OK");

assert.equal(classifyMlbConsiderations(makeConsideration("Arizona Diamondbacks traded RHP Example Player to Boston Red Sox for not cash.",109,111,{id:1,fullName:"Example Player"}),109,considerationClubs,true),undefined);
const oldDotson={...mlbVerifiedRow("950804-2026-11-20","Arizona Diamondbacks","Luke Dotson","lanzador zurdo"),tradeConsiderations:futureEvidence};
const oldOviedo={...mlbVerifiedRow("950804-2026-11-20","Arizona Diamondbacks","Johan Oviedo","lanzador derecho"),tradeConsiderations:futureEvidence};
const oldGeneric={...oldDotson,player:null,description:"Arizona Diamondbacks registró un intercambio relacionado con Luke Dotson and Future Considerations (lanzador zurdo)."};
const preservedFuture=projectVerifiedMlbTrades([oldDotson,oldOviedo,oldGeneric],"Arizona Diamondbacks");
assert.equal(preservedFuture.length,2);assert.equal(preservedFuture.filter(r=>r.description.includes("un jugador por designar posteriormente o una compensación económica")).length,1);assert.ok(preservedFuture.every(r=>!r.description.includes("Contraprestaciones futuras:")));
console.log("MLB consideration boundary and legacy note regression: OK");

const {officialKey,auditClub}=require("./audit-mlb-history-reconciliation.cjs");
const archiveAuditRow={key:"950973-2026-11-24",date:"2026-11-24",label:"Movimiento de plantilla",description:"Chicago Cubs registró un movimiento oficial de plantilla. Consulta la fuente para más detalles.",player:null,isConfirmedSigning:false,isConfirmedWaiverClaim:false,isConfirmedRelease:false,tradeDirection:null,tradeCounterpart:null};
const archivedComposite={...archiveAuditRow,key:archiveAuditRow.key+"|"+JSON.stringify([archiveAuditRow.date,archiveAuditRow.label,"",archiveAuditRow.description])};
const differentOfficialId={...archiveAuditRow,key:"950971-2026-11-24"};
const testArchive=[archivedComposite],testLive=[archiveAuditRow,differentOfficialId];
const beforeAudit=JSON.stringify([testArchive,testLive]);
const audit=auditClub(testArchive,testLive);
assert.equal(audit.exact,1);assert.equal(audit.newCandidates,1);assert.equal(audit.otherId,1);assert.equal(audit.unmatchedArchived,0);
assert.equal(JSON.stringify([testArchive,testLive]),beforeAudit);
assert.equal(officialKey({...archivedComposite,description:"changed"}),null);
assert.equal(auditClub([archiveAuditRow],[{...archiveAuditRow,description:"changed"}]).changedText,1);
assert.equal(auditClub([archiveAuditRow],[archiveAuditRow,archiveAuditRow]).ambiguous,2);
assert.equal(auditClub([archiveAuditRow,archivedComposite],[archiveAuditRow]).ambiguous,1);
const tradeAudit={...archiveAuditRow,key:"950804-2026-11-24",label:"Intercambio",player:"Luke Dotson",description:"Trade test"};
const enrichedAudit={...tradeAudit,tradeDirection:"sent",tradeCounterpart:"Boston Red Sox",tradeConsiderations:{sourceDescription:"test",terms:[{kind:"future",fromTeamId:109,toTeamId:111}]}};
assert.equal(auditClub([tradeAudit],[enrichedAudit]).metadata,1);
assert.equal(auditClub([enrichedAudit],[{...enrichedAudit,tradeDirection:"received"}]).ambiguous,1);
assert.equal(auditClub([enrichedAudit],[{...enrichedAudit,tradeConsiderations:{...enrichedAudit.tradeConsiderations,terms:[{kind:"cash",fromTeamId:109,toTeamId:111}]}}]).ambiguous,1);
assert.equal(auditClub([tradeAudit],[{...tradeAudit,player:"Johan Oviedo"}]).newCandidates,1);
assert.equal(auditClub([tradeAudit],[]).unmatchedArchived,1);
assert.deepEqual(auditClub([{...tradeAudit,key:"bad"}],[tradeAudit]).invalidSaved,[0]);
console.log("MLB read-only archive reconciliation: OK");
