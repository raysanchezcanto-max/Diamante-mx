import MovementHistoryFilters from "@/components/MovementHistoryFilters";
import { movementFilterGroups } from "@/lib/movementHistoryFilters";
import MovementHistoryStatus from "@/components/MovementHistoryStatus";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStandings } from "@/lib/mlb";
import { getTeamLogo } from "@/lib/teamLogos";
import { getMlbClub, mlbOfficialTeamUrl } from "@/lib/mlbClubDirectory";
import {
  getMlbClubOverview, getMlbClubRoster, getMlbClubTransactions, getMlbClubNextGame,
  getMlbClubNews,
} from "@/lib/mlbClubContent";
import MlbClubEditorialHistory from "@/components/MlbClubEditorialHistory";
import { mlbEditorialHistory } from "@/lib/mlbHistoryEditorial";
import MlbRosterHeadshot from "@/components/MlbRosterHeadshot";
import MlbMexicanConnections from "@/components/MlbMexicanConnections";
import ClubStatisticsProfile from "@/components/ClubStatisticsProfile";
import { getClubSeasonStandings, getLatestClubSeasonStatistics, mexicoSeasonYear } from "@/lib/clubStatistics";
import LmbClubTabs, { type LmbClubView } from "@/components/LmbClubTabs";
import { CLUB_PROFILE_COPY as COPY } from "@/lib/clubProfileCopy";
import { getMlbClubVerifiedVideos } from "@/lib/mlbClubVideos";
import { mlbTransferPresentation } from "@/lib/movementTransferPresentation";
import { findVerifiedMlbSigning, findVerifiedMlbWaiverClaim, findVerifiedMlbTrade, findVerifiedMlbRelease } from "@/lib/mlbNewsMovements";
import MovementPeopleDetails from "@/components/MovementPeopleDetails";
import MovementCounterpartLogo from "@/components/MovementCounterpartLogo";

export const revalidate = 1800;
type PageProps = {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ vista?: string;estilo?:string }>;
};
const views: LmbClubView[] = ["resumen", "estadisticas", "plantilla", "movimientos", "grandes-ligas", "historia"];
const storyDateLabel = (iso: string | null): string => iso
  ? new Intl.DateTimeFormat("es-MX", {day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(iso)) + " (RSS)"
  : "Fecha no indicada";
const movementDateLabel = (value: string) => new Intl.DateTimeFormat("es-MX", {
  timeZone: "UTC", day: "numeric", month: "short", year: "numeric",
}).format(new Date(value + "T12:00:00Z"));
const dateLabel = (value: string) => new Intl.DateTimeFormat("es-MX", {
  timeZone: "America/Mexico_City", day: "numeric", month: "long", year: "numeric",
}).format(new Date(value));
// Titular breve solo cuando MLB identifica explícitamente a la persona.
const movementPlayerTitle=(player:string|null|undefined,description:string):string|null=>{
 if(player?.trim())return player.trim();
 const found=description.match(
  /\b(?:intercambi[oó]|activ[oó]|desactiv[oó]|contrat[oó]|adquiri[oó])\s+a\s+([A-ZÁÉÍÓÚÑ][\p{L}.'-]+(?:\s+[A-ZÁÉÍÓÚÑ][\p{L}.'-]+){1,3})(?=\s*\(|\s+(?:con|a cambio|de|desde|por|tras)|[.;]|$)/u
 )?.[1]?.trim();
 return found??null;
};
const gameDateLabel = (value: string) => new Intl.DateTimeFormat("es-MX", {
  timeZone: "America/Mexico_City",
  weekday: "long", day: "numeric", month: "long",
  hour: "numeric", minute: "2-digit",
}).format(new Date(value));

export async function generateMetadata({ params }: Pick<PageProps, "params">): Promise<Metadata> {
  const { id } = await params;
  const club = getMlbClub(Number(id));
  return {
    title: club ? club.name + " | Equipos MLB | Diamante MX" : "Equipos MLB | Diamante MX",
    description: club
      ? "Noticias y reportes de MLB.com, plantilla, movimientos, historia y estadísticas de " + club.name + "."
      : "Clubes de Grandes Ligas",
  };
}

export default async function MlbClubProfile({ params, searchParams }: PageProps) {
  const [{ id }, q] = await Promise.all([params, searchParams]);
  const club = getMlbClub(Number(id));
  if (!club || String(club.id) !== id) notFound();
  const view: LmbClubView = views.includes(q?.vista as LmbClubView)
    ? (q?.vista as LmbClubView) : "resumen";
  const [overview, summaryStandings, roster, transactions, nextGame, statistics, news] = await Promise.all([
    getMlbClubOverview(club),
    view === "resumen" ? getStandings() : Promise.resolve([]),
    view === "plantilla" ? getMlbClubRoster(club) : Promise.resolve(null),
    (view === "movimientos" || view === "resumen") ? getMlbClubTransactions(club) : Promise.resolve(null),
    view === "resumen" ? getMlbClubNextGame(club) : Promise.resolve(null),
    view === "estadisticas" ? getLatestClubSeasonStatistics("MLB", club.id, mexicoSeasonYear()) : Promise.resolve(null),
    view === "resumen" ? getMlbClubNews(club) : Promise.resolve(null),
  ]);
  const standings = view === "estadisticas"
    ? await getClubSeasonStandings("MLB", statistics?.season ?? mexicoSeasonYear())
    : summaryStandings;
  const logo = getTeamLogo("MLB", club.id, club.name);
  const home = "/equipos/mlb/" + club.id;
  const official = mlbOfficialTeamUrl(club);
  const record = standings.find(s => s.teamId === club.id);
  const editorial = mlbEditorialHistory(club.id);
  const videos = view === "resumen" ? getMlbClubVerifiedVideos(club.id) : [];
  // La noticia destacada ocupa el índice 0: nunca repetirla en las tarjetas.
  const secondaryNews = news?.items.slice(1, 4) ?? [];
  const featuredSigning = news?.items[0] && transactions?.sourceStatus === "connected"
    ? findVerifiedMlbSigning(news.items[0], transactions.items) : null;
  const featuredWaiverClaim = news?.items[0] && transactions?.sourceStatus === "connected"
    ? findVerifiedMlbWaiverClaim(news.items[0], transactions.items) : null;
  const featuredTrade = news?.items[0] && transactions?.sourceStatus === "connected"
    ? findVerifiedMlbTrade(news.items[0], transactions.items) : null;
  const featuredRelease = news?.items[0] && transactions?.sourceStatus === "connected"
    ? findVerifiedMlbRelease(news.items[0], transactions.items) : null;
  const divisionTeams = standings.filter(s => s.division === record?.division)
    .sort((a, b) => Number.parseFloat(b.pct) - Number.parseFloat(a.pct));
  const opponent = nextGame
    ? nextGame.awayId === club.id ? nextGame.home : nextGame.away
    : null;

  return <main className="clubProfile clubProfile--all">
    <header className="clubTopbar">
      <a className="clubBrand" href="/?league=mlb">
        <span className="clubDiamond" aria-hidden="true">◆</span>
        <strong>DIAMANTE <em>MX</em></strong>
      </a>
      <a className="clubBack" href="/?league=mlb">← Volver a MLB</a>
    </header>
    <div className="clubShell">
      <div className="clubHero clubDirectoryHero">
        <div className="clubHeroIdentity">
          <div className="clubHeroLogo">
            {logo ? <img src={logo} alt="" width={108} height={108}/>
              : <span aria-hidden="true">⚾</span>}
          </div>
          <div className="clubHeroText">
            <span className="clubKicker"><span className="clubHeroKickerDesktop">EQUIPOS · GRANDES LIGAS</span><span className="clubHeroKickerMobile">MLB · EQUIPOS</span></span>
            <h1>{club.name}</h1>
            <p>{overview.division} · Temporada {new Date().getUTCFullYear()} y archivo histórico</p>
          </div>
        </div>
        <div className="clubHeroMeta">
          <div><span>ESTADIO</span><strong>{overview.stadium ?? "Por verificar"}</strong></div>
          <div><span>{overview.capacity ? "CAPACIDAD" : "LIGA"}</span>
            <strong>{overview.capacity
              ? new Intl.NumberFormat("es-MX").format(overview.capacity) + " espectadores"
              : overview.league}</strong></div>
          <div className="clubHeroLinks">
            <a href={official} target="_blank" rel="noopener noreferrer">Ficha MLB ↗</a>
            <a href={official + "/tickets"} target="_blank" rel="noopener noreferrer">Boletos ↗</a>
            <a href={official + "/roster"} target="_blank" rel="noopener noreferrer">Plantilla oficial ↗</a>
          </div>
        </div>
      </div>

      <LmbClubTabs home={home} clubName={club.name} currentView={view}/>

      {view === "resumen" && <div className="clubContentGrid">
        <aside className="clubSideLeft">
          <section className="clubPanel clubRecordPanel">
            <span className="clubKicker">ÚLTIMA TABLA MLB DISPONIBLE</span>
            <h2>{COPY.summary.recordTitle}</h2>
            <div className="clubRecordGrid">
              <div><strong>{record?.wins ?? "—"}</strong><span>GANADOS</span></div>
              <div><strong>{record?.losses ?? "—"}</strong><span>PERDIDOS</span></div>
              <div><strong>{record?.pct ?? "—"}</strong><span>PCT</span></div>
            </div>
            <p>Datos de temporada regular publicados por MLB; no son un marcador en vivo.</p>
          </section>
              <section className="clubPanel clubCalendarPanel">
            <span className="clubKicker">{COPY.summary.calendarKicker("MLB")}</span>
            <h2>{COPY.summary.calendarTitle}</h2>
            <div className="clubCalendarEmblem" aria-hidden="true">⚾</div>
            {nextGame ? <>
              <strong>{club.name} vs. {opponent}</strong>
              <p>{gameDateLabel(nextGame.date)}</p>
              <a href={"/game/mlb/" + nextGame.id}>Ver próximo encuentro ↗</a>
            </> : <>
              <strong>Próxima fecha por confirmar</strong>
              <p>No mostramos un encuentro hasta contar con un calendario oficial verificable.</p>
              <a href={official + "/schedule"} target="_blank" rel="noopener noreferrer">
                Consultar programación MLB ↗</a>
            </>}
          </section>
        </aside>
        <div className="clubMainColumn">
          {news?.items.length ? <article className="clubFeature"
            aria-label={(news.items[0].isSourcedReport ? "Reporte periodístico sobre " : "Publicación de MLB.com sobre ") + club.name}>
            {logo && <img className="clubFeatureEmblem" src={logo} alt=""/>}
            <div className="clubFeatureShade" aria-hidden="true"/>
            <div className="clubFeatureContent">
              <span className="clubKicker">{news.items[0].isSourcedReport ? "REPORTE PERIODÍSTICO · MLB.COM" : "PUBLICACIÓN · MLB.COM"} · {storyDateLabel(news.items[0].date)}</span>
              <h2>{news.items[0].title}</h2>
              <p>{featuredSigning
                 ? "MLB StatsAPI registra una contratación de " + featuredSigning.player +
                   " el " + movementDateLabel(featuredSigning.date) +
                   ". El registro verifica el movimiento, no necesariamente las condiciones mencionadas en el artículo."
                 : featuredWaiverClaim
                   ? "MLB StatsAPI registra un reclamo de waivers de " + featuredWaiverClaim.player +
                     " el " + movementDateLabel(featuredWaiverClaim.date) +
                     ". Se verificó la incorporación, no otras operaciones citadas en la noticia."
                   : featuredTrade
                     ? "MLB StatsAPI registra el intercambio de " + featuredTrade.player +
                       " el " + movementDateLabel(featuredTrade.date) + ": " +
                       (featuredTrade.direction === "received" ? "recibido por " : "cedido por ") +
                       club.name + (featuredTrade.counterpart ?
                         (featuredTrade.direction === "received" ? " desde " : " a ") + featuredTrade.counterpart : "") +
                       ". El registro verifica el traslado del jugador, no todas las condiciones de la nota."
                     : featuredRelease
                       ? "MLB StatsAPI registra la liberación de " + featuredRelease.player +
                         " por " + club.name + " el " + movementDateLabel(featuredRelease.date) +
                         ". La liberación está registrada; no se infiere el próximo equipo ni los términos de salida."
                       : news.items[0].isSourcedReport
                         ? "Información publicada por MLB.com con base en fuentes o reportes; no implica confirmación oficial del club."
                   : "Noticia publicada por MLB.com sobre " + club.name + "; no necesariamente es un comunicado institucional."}
                {!news.items[0].date && " MLB no indicó fecha verificable."}</p>
              {featuredSigning && <a href={home + "?vista=movimientos"}
                className="clubDirectoryDetailLink">MOVIMIENTO REGISTRADO · MLB · {movementDateLabel(featuredSigning.date)} ↗</a>}
              {featuredWaiverClaim && <a href={home + "?vista=movimientos"}
                className="clubDirectoryDetailLink">RECLAMO DE WAIVERS REGISTRADO · MLB · {movementDateLabel(featuredWaiverClaim.date)} ↗</a>}
              {featuredTrade && <a href={home + "?vista=movimientos"}
                className="clubDirectoryDetailLink">INTERCAMBIO REGISTRADO · MLB · {featuredTrade.direction === "received" ? "RECIBIDO" : "CEDIDO"} · {movementDateLabel(featuredTrade.date)} ↗</a>}
              {featuredRelease && <a href={home + "?vista=movimientos"}
                className="clubDirectoryDetailLink">LIBERACIÓN REGISTRADA · MLB · {movementDateLabel(featuredRelease.date)} ↗</a>}
              <a href={news.items[0].url} target="_blank" rel="noopener noreferrer">
                Leer noticia en MLB ↗</a>
            </div>
          </article> : editorial ? <article className="clubFeature" aria-label={"Reportaje verificado de " + club.name}>
            {logo && <img className="clubFeatureEmblem" src={logo} alt=""/>}
            <div className="clubFeatureShade" aria-hidden="true"/>
            <div className="clubFeatureContent">
              <span className="clubKicker">{editorial.featuredStory.kicker}</span>
              <h2>{editorial.featuredStory.title}</h2>
              <p>{editorial.featuredStory.excerpt}</p>
              <a href={editorial.featuredStory.url} target="_blank" rel="noopener noreferrer">
                Leer nota oficial ↗</a>
            </div>
          </article> : <section className="clubDirectoryNotice" aria-label={"Noticias de " + club.name}>
            <span className="clubKicker">FUENTE DE NOTICIAS · MLB.COM</span>
            <h2>Publicaciones de MLB.com</h2>
            <p>Consulta las noticias sobre {club.name} publicadas en MLB.com.
              Todavía no hay artículos individuales verificables para mostrar dentro de Diamante MX.</p>
            <a href={official + "/news"} target="_blank" rel="noopener noreferrer">
              Noticias del equipo en MLB ↗</a>
          </section>}
          <section className="clubEditorialSection">
            <div className="clubSectionTitle">
              <div><span className="clubKicker">NOTICIAS · MLB.COM</span>
                <h2>{COPY.summary.newsTitle}</h2></div>
            </div>
            <p className="clubSmallNote">{news?.items.length
              ? "Titulares publicados en MLB.com sobre " + club.name + ". Las fechas corresponden al canal RSS y pueden diferir de las del artículo. Se actualizan aproximadamente cada 30 minutos; los reportes atribuidos a fuentes no equivalen a anuncios del club."
              : "No se recibieron artículos verificables de MLB.com en esta consulta."}</p>
            {secondaryNews.length ? <div className="clubNewsGrid">
              {secondaryNews.map(story => {
                const signing = transactions?.sourceStatus === "connected"
                  ? findVerifiedMlbSigning(story, transactions.items) : null;
                const waiverClaim = transactions?.sourceStatus === "connected"
                  ? findVerifiedMlbWaiverClaim(story, transactions.items) : null;
                const trade = transactions?.sourceStatus === "connected"
                  ? findVerifiedMlbTrade(story, transactions.items) : null;
                const release = transactions?.sourceStatus === "connected"
                  ? findVerifiedMlbRelease(story, transactions.items) : null;
                return <a href={story.url} className="clubNewsCard" key={story.url}
                  target="_blank" rel="noopener noreferrer">
                  <span>{story.isSourcedReport ? "REPORTE · MLB.COM" : "PUBLICACIÓN · MLB.COM"} · {storyDateLabel(story.date)}</span>
                  <strong>{story.title}</strong>
                  {signing && <small>CONTRATACIÓN REGISTRADA · MLB · {movementDateLabel(signing.date)}</small>}
                  {waiverClaim && <small>INCORPORACIÓN POR WAIVERS · MLB · {movementDateLabel(waiverClaim.date)}</small>}
                  {trade && <small>INTERCAMBIO REGISTRADO · MLB · {trade.direction === "received" ? "RECIBIDO" : "CEDIDO"} · {movementDateLabel(trade.date)}</small>}
                  {release && <small>LIBERACIÓN REGISTRADA · MLB · {movementDateLabel(release.date)}</small>}
                  <small>Leer en MLB.com ↗</small>
                </a>;
              })}
            </div> : <div className="clubDirectoryNotice">
              <p>{news?.items.length
                ? "Por ahora solo hay una noticia disponible; ya aparece como destacada arriba."
                : "Consulta las noticias disponibles en el portal del club."}</p>
              <a href={official + "/news"} target="_blank" rel="noopener noreferrer">
                Ver más en MLB.com ↗</a>
            </div>}
          </section>
          <section className="clubEditorialSection" aria-label={"Videos relacionados con " + club.name}>
            <div className="clubSectionTitle">
              <div><span className="clubKicker">{COPY.summary.videosKicker("MLB")}</span>
                <h2>{COPY.summary.videosTitle}</h2></div>
              <a href={official + "/video"} target="_blank" rel="noopener noreferrer">
                Ver catálogo MLB ↗</a>
            </div>
            {videos.length ? <div className="clubVideoGrid">
              {videos.map(video => <a className="clubVideoCard" href={video.url}
                target="_blank" rel="noopener noreferrer" key={video.url}>
                <span className="clubVideoCardKicker"><span aria-hidden="true">▶</span>
                  VIDEO OFICIAL MLB · {video.duration}</span>
                <strong>{video.title}</strong>
                <p>{video.description}</p>
                <small>{video.date} · Ver video en MLB ↗</small>
              </a>)}
            </div> : <div className="clubDirectoryNotice">
              <p>El catálogo audiovisual oficial de {club.name} se encuentra disponible
                en MLB. La selección de clips individuales está en revisión.</p>
            </div>}
          </section>
        </div>
        <aside className="clubSideRight">
          <section className="clubPanel">
            <div className="clubSideHeading"><h2>{COPY.summary.headlineTitle}</h2>
              <span>MLB</span></div>
            {news?.items.length ? <div className="clubMlbHeadlines">
              {news.items.slice(0, 3).map(story =>
                <a key={story.url} href={story.url} target="_blank" rel="noopener noreferrer">
                  {story.title}<span> ↗</span>
                </a>)}
            </div> : <p className="clubSmallNote">Consulta la actualidad en la fuente oficial del club.</p>}
            <a href={official + "/news"} target="_blank" rel="noopener noreferrer">
              Todas las noticias MLB ↗</a>
          </section>
          <section className="clubPanel">
            <div className="clubSideHeading"><h2>Legado del club</h2><span>MLB</span></div>
            <p className="clubSmallNote">{editorial
              ? editorial.pennants.length + (editorial.pennants.length === 1 ? " banderín de liga y " : " banderines de liga y ") +
                editorial.divisionTitles.length + (editorial.divisionTitles.length === 1 ? " título divisional hasta " : " títulos divisionales hasta ") +
                editorial.titlesVerifiedThrough + "."
              : "Consulta el historial de la franquicia, sus figuras documentadas y el archivo de sus logros deportivos."}</p>
            <a href={home + "?vista=historia"} className="clubDirectoryDetailLink">
              Historia y palmarés ↗</a>
            <a href="https://baseballhall.org/hall-of-famers" target="_blank"
              rel="noopener noreferrer" className="clubDirectoryDetailLink" style={{ display: "block" }}>
              Salón de la Fama ↗</a>
          </section>
        </aside>
      </div>}

      {view === "estadisticas" && <ClubStatisticsProfile league="MLB" clubName={club.name}
        teamId={club.id} season={statistics?.season ?? mexicoSeasonYear()}
        standings={divisionTeams} statistics={statistics} standingsUrl="/?league=mlb#posiciones"
        officialStatsUrl={`https://www.mlb.com/es/${club.webSlug}/stats`}/>}

      {view === "plantilla" && <section className="clubRosterContent">
        <div className="clubSectionTitle">
          <div><span className="clubKicker">PLANTILLA · {roster?.sourceStatus === "connected"
            ? "FUENTE OFICIAL MLB" : "NO VERIFICADA"}</span>
            <h2>{COPY.roster.title(club.name)}</h2></div>
          <a href={official + "/roster"} target="_blank" rel="noopener noreferrer">
            {COPY.roster.sourceLabel}</a>
        </div>
        <p className="clubSmallNote">{roster?.sourceStatus === "connected"
          ? "Plantilla de hasta 40 jugadores, posiciones y dorsales según la respuesta oficial de MLB. Las plantillas cambian durante la temporada y pueden estar sujetas a ajustes."
          : "MLB no devolvió una plantilla válida en esta consulta; no añadimos jugadores inventados."}</p>
        {roster?.groups.length ? <div className="clubRosterGrid">
          {roster.groups.map(group => <section className="clubRosterGroup" key={group.name}>
            <h3>{group.name} <span>{group.players.length}</span></h3>
            <div className="clubRosterPlayers">{group.players.map(player =>
              <div className="clubRosterPlayer" key={player.id}>
                <MlbRosterHeadshot playerId={player.id} name={player.name}/>
                <span className="clubRosterPlayerInfo"><strong>{player.name}</strong>
                  <small>#{player.number} · {player.position}</small></span>
              </div>)}</div>
          </section>)}
        </div> : <div className="clubDirectoryNotice">
          <p>Plantilla temporalmente no disponible. Consulta la página oficial del club.</p>
        </div>}
      </section>}

      {view === "movimientos" && <section className={"clubMovementsContent clubMovementsContent--mlb"+(q?.estilo!=="original"?" clubMovementsContent--gemini":"")}>
        <div className="clubSectionTitle">
          <div><span className="clubKicker">{COPY.movements.kicker("MLB")}</span>
            <h2>{COPY.movements.title(club.name)}</h2></div>
          <a href={official + "/roster/transactions"} target="_blank" rel="noopener noreferrer">
            Consultar movimientos MLB ↗</a>
        </div>
        <MovementHistoryStatus league="MLB"/>
            <p className="clubSmallNote">{transactions?.sourceStatus === "connected"
          ? "Movimientos oficiales MLB recientes y archivo histórico disponible, presentados en español. Cuando la fuente no permite identificar un detalle con seguridad, se muestra una descripción general."
          : "La fuente reciente no estuvo disponible en esta consulta; se muestra el archivo si existe."}
          {" "}{COPY.movements.note}</p>
        {transactions?.items.length ? <MovementHistoryFilters items={transactions.items.map(item => {const transfer=mlbTransferPresentation(item.label,item.description);const label=item.isConfirmedRelease ? "LIBERACIÓN REGISTRADA" : item.label;return {date:item.date,label,search:[item.player,item.description,item.tradeCounterpart,transfer?.otherClub].filter(Boolean).join(" "),groups:movementFilterGroups("MLB",label,false,item.player),card:<article className="clubMovementItem" key={item.key}>
            <div className="clubMovementDate">
              <span>{dateLabel(item.date + "T12:00:00Z")}</span>
              <span className="clubMovementType">{item.isConfirmedRelease ? "LIBERACIÓN REGISTRADA" : item.label}</span>
            </div>
            <div className="clubMovementBody">
              {logo && <img src={logo} alt="" width={53} height={53}/>}
              <div>{movementPlayerTitle(item.player,item.description||"")&&<h3>{movementPlayerTitle(item.player,item.description||"")}</h3>}
                <MovementPeopleDetails league="MLB" description={item.description || item.label} gemini={q?.estilo!=="original"} player={item.player} label={item.label} direction={item.tradeDirection}/>
                {item.tradeDirection ? <div className="clubMovementDirection">
                  <span>{item.tradeDirection === "received" ? "RECIBIDO EN INTERCAMBIO" : "CEDIDO EN INTERCAMBIO"}</span>
                  {item.tradeCounterpart && <>
                    {q?.estilo !== "original" && <MovementCounterpartLogo league="MLB" name={item.tradeCounterpart}/>}
                    <strong>{item.tradeCounterpart}</strong>
                  </>}
                </div> : transfer && <div className="clubMovementDirection">
                  <span>{transfer.label}</span>
                  {q?.estilo !== "original" && <MovementCounterpartLogo league="MLB" name={transfer.otherClub}/>}
                  <strong>{transfer.otherClub}</strong>
                </div>}
                <a href={official + "/roster/transactions"} target="_blank"
                  rel="noopener noreferrer">Consultar fuente oficial MLB ↗</a>
              </div>
            </div>
          </article>}})}/> : <div className="clubDirectoryNotice">
          <h3>{COPY.movements.noneTitle}</h3>
          <p>Una consulta vacía no demuestra que no hayan existido movimientos.</p>
          <a href={official + "/roster/transactions"} target="_blank" rel="noopener noreferrer">
            Ver historial oficial MLB ↗</a>
        </div>}
      </section>}

      {view === "grandes-ligas" && <MlbMexicanConnections club={club} logo={logo}/>}

      {view === "historia" && <MlbClubEditorialHistory
        club={club} overview={overview} logo={logo}/>}
    </div>
  </main>;
}
