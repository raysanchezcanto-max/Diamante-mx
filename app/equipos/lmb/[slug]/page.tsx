import MovementHistoryFilters from "@/components/MovementHistoryFilters";
import { movementFilterGroups } from "@/lib/movementHistoryFilters";
import MovementHistoryStatus from "@/components/MovementHistoryStatus";
import { CLUB_PROFILE_COPY as COPY } from "@/lib/clubProfileCopy";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLmbStandings } from "@/lib/lmb";
import { getTeamLogo } from "@/lib/teamLogos";
import { getLmbClub, findLmbClubByName } from "@/lib/lmbClubs";
import { getLmbClubNews, getLmbClubRoster, getLmbClubOverview, getLmbClubVideos } from "@/lib/lmbClubContent";
import { lmbReportsInReview } from "@/lib/lmbReportsInReview";
import { getLmbClubMovements } from "@/lib/lmbMovements";
import { previewLmbMovements } from "@/lib/officialMovementPreview";
import OfficialMovementPreviewSection from "@/components/OfficialMovementPreviewSection";
import OfficialStaffHistorySection from "@/components/OfficialStaffHistorySection";
import OfficialPlayerAnnouncementSection from "@/components/OfficialPlayerAnnouncementSection";
import { verifiedStaffNewsForClub } from "@/lib/verifiedStaffNewsCrosslink";
import { verifiedLmbPlayerNewsForClub } from "@/lib/verifiedLmbPlayerAnnouncements";
import { verifiedTransferNewsForClub, verifiedTransferNewsForMovement } from "@/lib/verifiedLmbTransferNews";
import MovementPeopleDetails from "@/components/MovementPeopleDetails";
import MovementCounterpartLogo from "@/components/MovementCounterpartLogo";
import { lmbMovementPlayerTitle } from "@/lib/lmbMovementPresentation";
import LmbToMlbClubProfile from "@/components/LmbToMlbClubProfile";
import { lmbClubChampionships } from "@/lib/lmbClubHistory";
import LmbClubEditorialHistory from "@/components/LmbClubEditorialHistory";
import LmbRosterHeadshot from "@/components/LmbRosterHeadshot";
import ClubStatisticsProfile from "@/components/ClubStatisticsProfile";
import LmbClubTabs from "@/components/LmbClubTabs";
import { LMB_TEAM_IDS_2026 } from "@/lib/lmbClubLeaders";
import { getClubSeasonStandings, getLatestClubSeasonStatistics, mexicoSeasonYear } from "@/lib/clubStatistics";

export const revalidate = 900;
type PageProps = {
  params: Promise<{slug: string}>;
  searchParams?: Promise<{vista?: string;estilo?:string}>;
};
const views = [
  {id:"resumen",label:"Resumen"},
  {id:"estadisticas",label:"Estadísticas"},
  {id:"plantilla",label:"Plantilla"},
  {id:"movimientos",label:"Movimientos"},
  {id:"grandes-ligas",label:"Grandes Ligas"},
  {id:"historia",label:"Historia"},
] as const;
type View=typeof views[number]["id"];
const official=(slug:string)=>"https://lmb.com.mx/equipos/"+slug;
const formatDate=(d:string)=>new Intl.DateTimeFormat("es-MX",{
  day:"numeric",month:"long",year:"numeric",timeZone:"UTC"
}).format(new Date(d+"T12:00:00Z"));

export async function generateMetadata({params}:Pick<PageProps,"params">):Promise<Metadata>{
  const {slug}=await params;
  const club=getLmbClub(slug);
  return {
    title:club?club.name+" | Equipos LMB | Diamante MX":"Equipos LMB | Diamante MX",
    description:club?"Noticias, plantilla, movimientos, historial y vínculos con Grandes Ligas de "+club.name+".":"Clubes de Liga Mexicana de Beisbol",
  };
}
export default async function LmbClubProfile({params,searchParams}:PageProps){
  const [{slug},q]=await Promise.all([params,searchParams]);
  const club=getLmbClub(slug);
  if(!club)notFound();
  const view:View=views.some(v=>v.id===q?.vista)?(q?.vista as View):"resumen";
  const [overview,summaryStandings,news,roster,movements,statistics,videos]=await Promise.all([
    getLmbClubOverview(club.slug),
    view==="resumen"?getLmbStandings():Promise.resolve([]),
    view==="resumen"?getLmbClubNews(club.slug):Promise.resolve(null),
    view==="plantilla"?getLmbClubRoster(club.slug):Promise.resolve(null),
    (view==="movimientos" || view==="resumen")?getLmbClubMovements({
      profileUrl:official(club.slug),
      headingAliases:[club.bulletinHeading,club.bulletinHeading==="DOS LAREDOS"?"LAREDO":club.bulletinHeading],
      clubName:club.name,
      archive:[],
      maxCandidates:view==="resumen"?6:undefined,
    }):Promise.resolve(null),
    view==="estadisticas"?getLatestClubSeasonStatistics("LMB",LMB_TEAM_IDS_2026[club.slug],mexicoSeasonYear()):Promise.resolve(null),
    view==="resumen"?getLmbClubVideos(club.slug):Promise.resolve(null),
  ]);
  const standings=view==="estadisticas"
    ?await getClubSeasonStandings("LMB",statistics?.season??mexicoSeasonYear())
    :summaryStandings;
  const logo=getTeamLogo("LMB",0,club.name);
  const home="/equipos/lmb/"+club.slug;
  const titleYears=lmbClubChampionships(club.slug);
  const teamRecord=standings.find(row=>findLmbClubByName(row.team)?.slug===club.slug);
  const topStory=news?.stories[0];
  const reportsInReview=view==="resumen"?lmbReportsInReview(club.slug,(news?.stories??[]).map(item=>item.title)):[];
  // Misma tabla y titulares de referencia usados en el Resumen de Algodoneros.
  // Nunca mostramos estadísticas o noticias de otro club como respaldo.
  const zoneStandings=standings.filter(row=>{
    const team=findLmbClubByName(row.team);
    return team ? team.region===club.region :
      row.division.toLowerCase().includes(club.region.toLowerCase());
  }).sort((a,b)=>Number.parseFloat(b.pct)-Number.parseFloat(a.pct));
  // Evitar que una noticia aparezca dos veces en Resumen. El destacado
  // ocupa el índice 0; las tarjetas 1-3 y los titulares desde el índice 4.
  const relatedNews=(news?.stories??[]).slice(1,4);
  const headlines=(news?.stories??[]).slice(4,11);
  const movementPreview = view==="resumen" ? previewLmbMovements(movements?.movements ?? []) : [];
  const transferLinked=(url:string)=>verifiedTransferNewsForClub(club.slug,url,movements?.movements??[]);
  return (
    <main className="clubProfile clubProfile--all">
      <header className="clubTopbar">
        <a className="clubBrand" href="/?league=lmb">
          <span className="clubDiamond" aria-hidden="true">◆</span>
          <strong>DIAMANTE <em>MX</em></strong>
        </a>
        <a className="clubBack" href="/?league=lmb">← Volver a LMB</a>
      </header>
      <div className="clubShell">
        <div className="clubHero clubDirectoryHero">
          <div className="clubHeroIdentity">
            <div className="clubHeroLogo">{logo?<img src={logo} alt="" width={108} height={108}/>:<span aria-hidden="true">⚾</span>}</div>
            <div className="clubHeroText">
              <span className="clubKicker"><span className="clubHeroKickerDesktop">EQUIPOS · LIGA MEXICANA DE BEISBOL</span><span className="clubHeroKickerMobile">LMB · EQUIPOS</span></span>
              <h1>{club.name}</h1>
              <p>Zona {club.region} · Temporada 2026 y archivo histórico</p>
            </div>
          </div>
          <div className="clubHeroMeta">
            <div><span>ESTADIO</span><strong>{overview.stadium??"Consultar ficha oficial"}</strong></div>
            <div><span>CAPACIDAD</span>
              <strong>{overview.capacityDetail??(overview.capacity?overview.capacity.toLocaleString("es-MX")+" espectadores":"No informada")}</strong>
              {overview.capacitySource&&<a className="clubCapacitySource" href={overview.capacitySource}
                target="_blank" rel="noopener noreferrer">Capacidades por sede · fuente ↗</a>}
            </div>
            <div className="clubHeroLinks">
              <a href={official(club.slug)} target="_blank" rel="noopener noreferrer">Ficha LMB ↗</a>
              {overview.website&&<a href={overview.website} target="_blank" rel="noopener noreferrer">
                {overview.website.toLowerCase().includes("store") ? "Tienda del club ↗" : "Sitio del club ↗"}
              </a>}
              {overview.tickets&&<a href={overview.tickets} target="_blank" rel="noopener noreferrer">Boletos ↗</a>}
            </div>
          </div>
        </div>

        <LmbClubTabs home={home} clubName={club.name} currentView={view} />

        {view==="resumen"&&(
          <div className="clubContentGrid">
            <aside className="clubSideLeft">
              <section className="clubPanel clubRecordPanel">
                <span className="clubKicker">ÚLTIMA TABLA LMB DISPONIBLE</span>
                <h2>{COPY.summary.recordTitle}</h2>
                <div className="clubRecordGrid">
                  <div><strong>{teamRecord?.wins??"—"}</strong><span>GANADOS</span></div>
                  <div><strong>{teamRecord?.losses??"—"}</strong><span>PERDIDOS</span></div>
                  <div><strong>{teamRecord?.pct??"—"}</strong><span>PCT</span></div>
                </div>
                <p>Datos de la tabla oficial disponible; no son un marcador en directo.</p>
              </section>
              <section className="clubPanel clubCalendarPanel">
                <span className="clubKicker">{COPY.summary.calendarKicker("LMB")}</span>
                <h2>{COPY.summary.calendarTitle}</h2>
                <div className="clubCalendarEmblem" aria-hidden="true">⚾</div>
                <strong>Próxima fecha por confirmar</strong>
                <p>No mostramos el siguiente encuentro hasta contar con un calendario verificable del club.</p>
                <a href={official(club.slug)} target="_blank" rel="noopener noreferrer">Consultar programación en LMB ↗</a>
              </section>
            </aside>
            <div className="clubMainColumn">
              {topStory?(
                <section className="clubFeature" aria-label={"Noticia de "+club.name}>
                  {topStory.imageUrl?<img src={topStory.imageUrl} className="clubFeatureImage" alt="" loading="lazy"/>:
                    <div className="clubDirectoryHeroBadge">{logo?<img src={logo} width={140} height={140} alt=""/>:"⚾"}</div>}
                  <div className="clubFeatureShade"/>
                  <div className="clubFeatureContent">
                    <span className="clubKicker">NOTICIA DESTACADA · FUENTE OFICIAL LMB</span>
                    <h2>{topStory.title}</h2>
                    <p>Selección de publicaciones oficiales del club. Se actualiza al consultar la página.</p>
                    <a href={topStory.url} target="_blank" rel="noopener noreferrer">Leer nota en LMB ↗</a>
                    {verifiedStaffNewsForClub("LMB",club.slug,topStory.url).length>0&&<a href={home+"?vista=movimientos"} className="clubDirectoryDetailLink">CUERPO TÉCNICO · VER EVENTO DOCUMENTADO ↗</a>}
                    {verifiedLmbPlayerNewsForClub(club.slug,topStory.url).length>0&&<a href={home+"?vista=movimientos"} className="clubDirectoryDetailLink">REGRESO ANUNCIADO · NO ALTA DE ROSTER ↗</a>}
                    {transferLinked(topStory.url)&&<a href={home+"?vista=movimientos"} className="clubDirectoryDetailLink">CESIÓN DE DERECHOS · VER MOVIMIENTO ↗</a>}
                  </div>
                </section>
              ):(
                <section className="clubDirectoryNotice">
                  <span className="clubKicker">FUENTE DE NOTICIAS</span>
                  <h2>Publicaciones oficiales</h2>
                  <p>LMB no devolvió una selección verificable de noticias para este club. No mostramos artículos de otro equipo como respaldo.</p>
                  <a href={official(club.slug)} target="_blank" rel="noopener noreferrer">Consultar noticias en LMB ↗</a>
                </section>
              )}
              {reportsInReview.length>0&&<section className="clubEditorialSection" aria-label="Reportes periodísticos en seguimiento">
                <div className="clubSectionTitle"><div>
                  <span className="clubKicker">EN SEGUIMIENTO · SIN CONFIRMACIÓN OFICIAL</span>
                  <h2>Reportes por confirmar</h2>
                </div></div>
                <p className="clubSmallNote">Cobertura periodística identificada; no es una contratación oficial ni una transacción en listas de reserva.</p>
                <div className="clubNewsGrid">{reportsInReview.map(report=><a href={report.articleUrl}
                  className="clubNewsCard" key={report.articleUrl} target="_blank" rel="noopener noreferrer">
                  <span>REPORTE · {formatDate(report.date)}</span>
                  <strong>{report.headline}</strong>
                  <small>{report.sourceName} · Leer reporte ↗</small>
                </a>)}</div>
              </section>}
              <section className="clubEditorialSection">
                <div className="clubSectionTitle">
                  <div>
                    <span className="clubKicker">{news?.sourceStatus==="connected"?"NOTICIAS · FUENTE LMB":"NOTICIAS · SIN CONEXIÓN"}</span>
                    <h2>{COPY.summary.newsTitle}</h2>
                  </div>
                </div>
                <p className="clubSmallNote">La liga selecciona estas publicaciones. Consulta automática de fuentes oficiales con caché aproximada de 15 minutos. Las secciones destacadas de LMB no garantizan orden cronológico; los reportes sin confirmar se muestran aparte.</p>
                <div className="clubNewsGrid">
                  {relatedNews.map(story=><a href={story.url} className="clubNewsCard" key={story.url} target="_blank" rel="noopener noreferrer">
                    {story.imageUrl&&<img src={story.imageUrl} className="clubNewsThumb" alt="" loading="lazy"/>}
                    <span>{story.label}</span><strong>{story.title}</strong>{verifiedStaffNewsForClub("LMB",club.slug,story.url).length>0&&<small>CUERPO TÉCNICO · EVENTO DOCUMENTADO</small>}{verifiedLmbPlayerNewsForClub(club.slug,story.url).length>0&&<small>REGRESO ANUNCIADO · NO ALTA DE ROSTER</small>}{transferLinked(story.url)&&<small>CESIÓN DE DERECHOS · MOVIMIENTO DOCUMENTADO</small>}<small>Leer en LMB ↗</small>
                  </a>)}
                </div>
                {!relatedNews.length&&(
                  <p className="clubSmallNote">No hay otras noticias verificadas para este club en la consulta actual.</p>
                )}
              </section>
              <OfficialMovementPreviewSection league="LMB" clubName={club.name}
                 items={movementPreview} movementsHref={home+"?vista=movimientos"}
                 officialSourceHref="https://lmb.com.mx/movimientos"/>
              <OfficialStaffHistorySection league="LMB" clubSlug={club.slug} recentPreview={movementPreview}/>
              <OfficialPlayerAnnouncementSection clubSlug={club.slug} recentPreview={movementPreview} movementsHref={home+"?vista=movimientos"}/>
              <section className="clubEditorialSection" aria-label={"Videos de béisbol relacionados con "+club.name}>
                <div className="clubSectionTitle">
                  <div>
                    <span className="clubKicker">{COPY.summary.videosKicker("LMB")}</span>
                    <h2>{COPY.summary.videosTitle}</h2>
                  </div>
                  <a href="https://lmb.com.mx/videos" target="_blank" rel="noopener noreferrer">
                    Ver catálogo LMB ↗
                  </a>
                </div>
                {videos?.videos.length ? (
                  <div className="clubVideoGrid">
                    {videos.videos.map((video,i)=>(
                      <a className="clubVideoCard" href={video.url}
                        target="_blank" rel="noopener noreferrer" key={video.url}>
                        <div className={"clubVideoPoster"+(video.imageUrl?" clubVideoPoster--clip":"")}>
                          {video.imageUrl ? (
                            <img src={video.imageUrl} alt="" className="clubVideoThumbnail" loading="lazy"/>
                          ) : logo ? (
                            <img src={logo} alt="" width={70} height={70}/>
                          ) : null}
                          <span aria-hidden="true">▶</span>
                          <small>CLIP {i+1}</small>
                        </div>
                        <strong>{video.title}</strong>
                      </a>
                    ))}
                  </div>
                ) : (
                  <div className="clubDirectoryNotice">
                    <p>LMB no devolvió clips identificados para {club.name} en la consulta actual.</p>
                    <a href="https://lmb.com.mx/videos" target="_blank" rel="noopener noreferrer">
                      Explorar catálogo oficial LMB ↗
                    </a>
                  </div>
                )}
                <p className="clubSmallNote">
                  Clips que la LMB publica en la ficha oficial de {club.name}.
                  La selección puede cambiar; la reproducción se realiza en LMB.
                </p>
              </section>
            </div>
            <aside className="clubSideRight">
              <section className="clubPanel">
                <div className="clubSideHeading">
                  <h2>{COPY.summary.headlineTitle}</h2>
                  <span>{news?.sourceStatus==="connected"?"LMB":"SIN DATOS"}</span>
                </div>
                {headlines.length>0?(
                  <div className="clubHeadlines">
                    {headlines.map((story,i)=>(
                      <a href={story.url} target="_blank" rel="noopener noreferrer" key={story.url}>
                        <span className="clubHeadlineIndex">{String(i+1).padStart(2,"0")}</span>
                        <strong>{story.title}{verifiedStaffNewsForClub("LMB",club.slug,story.url).length>0&&<small className="clubSmallNote"> · CUERPO TÉCNICO · EVENTO DOCUMENTADO</small>}{verifiedLmbPlayerNewsForClub(club.slug,story.url).length>0&&<small className="clubSmallNote"> · REGRESO ANUNCIADO · NO ALTA DE ROSTER</small>}{transferLinked(story.url)&&<small className="clubSmallNote"> · CESIÓN DE DERECHOS DOCUMENTADA</small>}</strong>
                      </a>
                    ))}
                  </div>
                ):(
                  <p className="clubSmallNote">Sin titulares adicionales confirmados para este equipo.</p>
                )}
              </section>
              <section className="clubPanel">
                <div className="clubSideHeading"><h2>Legado del club</h2><span>LMB</span></div>
                <p className="clubSmallNote">{titleYears.years.length}
                  {titleYears.years.length===1?" campeonato":" campeonatos"} documentados hasta 2026.
                  Consulta la historia del equipo y sus vínculos históricos verificados.
                </p>
                <a href={home+"?vista=historia"} className="clubDirectoryDetailLink">Historia y palmarés ↗</a>
                <a href="/salon-de-la-fama" className="clubDirectoryDetailLink" style={{display:"block"}}>
                  Salón de la Fama ↗
                </a>
              </section>
            </aside>
          </div>
        )}

        {view==="estadisticas"&&<ClubStatisticsProfile league="LMB" clubName={club.name}
          teamId={LMB_TEAM_IDS_2026[club.slug]} season={statistics?.season??mexicoSeasonYear()}
          standings={zoneStandings} statistics={statistics} standingsUrl="/?league=lmb#posiciones"
          officialStatsUrl="https://lmb.com.mx/estadisticas"/>}

        {view==="plantilla"&&(
          <section className="clubRosterContent">
            <div className="clubSectionTitle">
              <div><span className="clubKicker">PLANTILLA · {roster?.sourceStatus==="connected"?"FUENTE OFICIAL LMB":"NO VERIFICADA"}</span><h2>{COPY.roster.title(club.name)}</h2></div>
              <a href={official(club.slug)+"/roster"} target="_blank" rel="noopener noreferrer">{COPY.roster.sourceLabel}</a>
            </div>
            <p className="clubSmallNote">{roster?.sourceStatus==="connected"?
              "Nombres, dorsales, posiciones y fotografías vinculadas a la plantilla publicada por LMB. Consulta automática con caché aproximada de 30 minutos.":
              "La fuente oficial no devolvió una plantilla válida. No se sustituyó por la de otro club ni por una lista inventada."}</p>
            {roster?.roster.length?(
              <div className="clubRosterGrid">
                {roster.roster.map(group=>(
                  <section className="clubRosterGroup" key={group.name}>
                    <h3>{group.name} <span>{group.players.length}</span></h3>
                    <div className="clubRosterPlayers">{group.players.map(player=>(
                      <div className="clubRosterPlayer" key={player.playerId}>
                        <LmbRosterHeadshot playerId={player.playerId} name={player.name}/>
                        <span className="clubRosterPlayerInfo"><strong>{player.name}</strong><small>#{player.number} · {group.name}</small></span>
                      </div>
                    ))}</div>
                  </section>
                ))}
              </div>
            ):<div className="clubDirectoryNotice"><p>Plantilla temporalmente no disponible; puedes consultarla en la página oficial.</p></div>}
          </section>
        )}

        {view==="movimientos"&&(
          <section className={"clubMovementsContent"+(q?.estilo!=="original"?" clubMovementsContent--gemini":"")}>
            <div className="clubSectionTitle">
              <div><span className="clubKicker">{COPY.movements.kicker("LMB")}</span><h2>{COPY.movements.title(club.name)}</h2></div>
              <a href={official(club.slug)} target="_blank" rel="noopener noreferrer">Ver equipo en LMB ↗</a>
            </div>
            <MovementHistoryStatus league="LMB"/>
            <p className="clubSmallNote">
              {movements?.sourceStatus==="connected"?
                "Boletines de movimientos LMB con caché aproximada de 30 minutos y nombramientos institucionales verificados por separado.":
                "No fue posible confirmar el listado reciente de boletines; los nombramientos con comunicado institucional conservan su fuente individual."}
              {" "}Las altas de academia, bajas y cesiones de derechos no implican necesariamente cambios de la plantilla activa.
            </p>
            {movements?.movements.length?(
              <MovementHistoryFilters items={movements.movements.map((item,i)=>({date:item.date,label:item.type,search:[item.title,item.description,item.otherClub].filter(Boolean).join(" "),groups:movementFilterGroups("LMB",item.type,item.sourceKind==="official-appointment"),card:
                  <article className="clubMovementItem" key={item.url+item.description+i}>
                    <div className="clubMovementDate"><span>{formatDate(item.date)}</span><span className="clubMovementType">{item.type}</span></div>
                    <div className="clubMovementBody">
                      {logo&&<img src={logo} alt="" width={53} height={53}/>}
                      <div><h3>{lmbMovementPlayerTitle(item.title)}</h3><MovementPeopleDetails league="LMB" description={item.description} gemini={q?.estilo!=="original"} direction={item.exchange?undefined:item.direction} staff={item.sourceKind==="official-appointment"}/>
                        {item.direction && item.otherClub && (
                          <div className="clubMovementDirection" data-direction={item.exchange?undefined:item.direction}>
                            <span>{item.exchange?"INTERCAMBIO DE DERECHOS CON":item.direction === "out" ? (q?.estilo!=="original"?"→ ":"")+"DERECHOS CEDIDOS A" : (q?.estilo!=="original"?"← ":"")+"DERECHOS RECIBIDOS DE"}</span>
                            {q?.estilo!=="original"&&<MovementCounterpartLogo league="LMB" name={item.otherClub}/>}
                            <strong>{item.otherClub}</strong>
                          </div>
                        )}
                        <a href={item.url} target="_blank" rel="noopener noreferrer">Consultar comunicado LMB ↗</a>{verifiedTransferNewsForMovement(club.slug,item)&&<a href={verifiedTransferNewsForMovement(club.slug,item)!} target="_blank" rel="noopener noreferrer">Noticia relacionada ↗</a>}</div>
                    </div>
                  </article>
                }))}/>
            ):<div className="clubDirectoryNotice"><h3>{COPY.movements.noneTitle}</h3>
              <p>Esto no significa que no hayan existido operaciones. El historial publicado por LMB puede ser parcial.</p>
              <a href="https://lmb.com.mx/movimientos" target="_blank" rel="noopener noreferrer">Ver movimientos LMB ↗</a></div>}
            <p className="clubSmallNote">Los boletines se consultan periódicamente; los nombramientos oficiales documentados se incorporan por separado. No son alertas instantáneas ni un historial exhaustivo.</p>
          </section>
        )}

        {view==="grandes-ligas"&&(
          <LmbToMlbClubProfile club={club} logo={logo}/>
        )}

        {view==="historia"&&(
          <LmbClubEditorialHistory club={club} overview={overview} logo={logo}/>
        )}
      </div>
    </main>
  );
}
