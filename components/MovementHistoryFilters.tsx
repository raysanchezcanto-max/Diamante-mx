"use client";
import {useId,useMemo,useState,type ReactNode} from "react";
import {defaultMovementFilter,filterMovementRows,type MovementFilter,type MovementFilterItem} from "@/lib/movementHistoryFilters";
import styles from "./MovementHistoryFilters.module.css";

type Item=MovementFilterItem&{card:ReactNode};

export default function MovementHistoryFilters({items}:{items:Item[]}){
 const id=useId();
 const [filters,setFilters]=useState<MovementFilter>(defaultMovementFilter);
 const years=useMemo(()=>Array.from(new Set(items.map(item=>item.date.slice(0,4)).filter(year=>/^\d{4}$/.test(year)))).sort().reverse(),[items]);
 const labels=useMemo(()=>Array.from(new Set(items.map(item=>item.label).filter(Boolean))).sort((a,b)=>a.localeCompare(b,"es")),[items]);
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
    <label>Tipo de movimiento<select value={filters.label} onChange={event=>change("label",event.target.value)}><option value="">Todos los movimientos</option>{labels.map(label=><option key={label} value={label}>{label}</option>)}</select></label>
    <label>Grupo<select value={filters.group} onChange={event=>change("group",event.target.value)}><option value="">Todos los grupos</option><option value="players">Jugadores</option><option value="staff">Cuerpo técnico</option><option value="unknown">Sin clasificar</option></select></label>
    <label>Orden<select value={filters.order} onChange={event=>change("order",event.target.value==="oldest"?"oldest":"recent")}><option value="recent">Más recientes primero</option><option value="oldest">Más antiguos primero</option></select></label>
   </div>
   <p className={styles.count} role="status" aria-live="polite">Mostrando {visible.length} de {items.length} movimientos disponibles</p>
  </section>
  {visible.length?<div className="clubMovementsTimeline">{visible.map(item=>item.card)}</div>:<div className="clubDirectoryNotice"><h3>No se encontraron coincidencias</h3><p>Prueba otro nombre o cambia los filtros. El historial disponible no se ha eliminado.</p><button type="button" className={styles.reset} onClick={()=>setFilters(defaultMovementFilter)}>Ver todos los movimientos</button></div>}
 </>;
}
