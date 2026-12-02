"use client";
import {useId,useMemo,useState,type ReactNode} from "react";
import {defaultMovementFilter,filterMovementRows,type MovementFilter,type MovementFilterItem} from "@/lib/movementHistoryFilters";
import styles from "./MovementHistoryFilters.module.css";
import type {MovementType} from "@/lib/movementCardPresentation";

type Item=MovementFilterItem&{card:ReactNode};

export default function MovementHistoryFilters({items,catalog}:{items:Item[];catalog:MovementType[]}){
 const id=useId();
 const [filters,setFilters]=useState<MovementFilter>(defaultMovementFilter);
 const years=useMemo(()=>Array.from(new Set(items.map(item=>item.date.slice(0,4)).filter(year=>/^\d{4}$/.test(year)))).sort().reverse(),[items]);
 const counts=useMemo(()=>Object.fromEntries(catalog.map(type=>[type.id,items.filter(item=>(item.typeIds??[]).includes(type.id)).length])),[items,catalog]);
 const visible=useMemo(()=>filterMovementRows(items,filters),[items,filters]);
 const active=Boolean(filters.query||filters.year||filters.label||filters.group||filters.order!=="recent");
 function change<K extends keyof MovementFilter>(key:K,value:MovementFilter[K]){
  setFilters(current=>({...current,[key]:value}));
 }
 return <>
  <section className={styles.panel} aria-labelledby={id+"-title"}>
   <div className={styles.header}><strong id={id+"-title"}>Buscar en movimientos</strong>
    <button type="button" className={styles.reset} disabled={!active} onClick={()=>setFilters(defaultMovementFilter)}>Limpiar filtros</button>
   </div>
   <label className={styles.search}>Buscar nombre o palabra clave
    <input type="search" value={filters.query} onChange={event=>change("query",event.target.value)} placeholder="Jugador, cuerpo técnico, equipo..." />
   </label>
   <div className={styles.grid}>
    <label>Año del movimiento<select value={filters.year} onChange={event=>change("year",event.target.value)}><option value="">Todos los años</option>{years.map(year=><option key={year} value={year}>{year}</option>)}</select></label>
    <label>Grupo<select value={filters.group} onChange={event=>change("group",event.target.value)}><option value="">Todos los grupos</option><option value="players">Jugadores</option><option value="staff">Cuerpo técnico</option><option value="unknown">Sin clasificar</option></select></label>
    <label>Orden<select value={filters.order} onChange={event=>change("order",event.target.value==="oldest"?"oldest":"recent")}><option value="recent">Más recientes primero</option><option value="oldest">Más antiguos primero</option></select></label>
   </div>
   <fieldset className={styles.types}><legend>Tipo de movimiento</legend>
    <div className={styles.chips}>
     <button type="button" className={styles.chip} aria-pressed={!filters.label} onClick={()=>change("label","")}>Todos ({items.length})</button>
     {catalog.map(type=><button type="button" key={type.id} data-movement-filter={type.id} data-empty={counts[type.id]===0} className={styles.chip} aria-pressed={filters.label===type.id} onClick={()=>change("label",filters.label===type.id?"":type.id)}>{type.label} ({counts[type.id]??0})</button>)}
    </div>
   </fieldset>
   <p className={styles.count} role="status" aria-live="polite">Mostrando <strong>{visible.length}</strong> de <strong>{items.length}</strong> movimientos</p>
  </section>
  {visible.length?<div className="clubMovementsTimeline">{visible.map(item=>item.card)}</div>:<div className="clubDirectoryNotice"><h3>{filters.label&&counts[filters.label]===0?"No hay movimientos de este tipo para este equipo.":"No se encontraron coincidencias"}</h3><p>Prueba otro nombre o cambia los filtros. El historial disponible no se ha eliminado.</p><button type="button" className={styles.reset} onClick={()=>setFilters(defaultMovementFilter)}>Ver todos los movimientos</button></div>}
 </>;
}
