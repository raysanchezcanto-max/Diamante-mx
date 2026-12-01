# Diamante MX — Continuidad desde el 25–26 de noviembre de 2026

Complemento de [PROJECT_STATUS.md](../PROJECT_STATUS.md). No sustituye ni elimina el historial: el conector devuelve el archivo principal truncado y no es seguro reescribirlo.

## Cambios confirmados
- Tomateros: tres incorporaciones y reasignación de Robinson Cancel; commit 243eac6, Vercel READY. Validación visual de fichas pendiente.
- Pizarra: a3076d3 conserva estructura con datos pendientes sin simular bases u outs. 62016ee (READY en producción) elimina DOBLE, compacta FINAL y alinea tarjetas EN VIVO. La usuaria aprobó continuar; comprobación exhaustiva con partidos reales y sincronización de feeds pendientes.
- 04cbeff (READY en producción): conserva boletines históricos LMB fuera de la ventana reciente; incluye 16/oct/2026. Pendiente validar contenido efectivo de Toros, Sultanes y Bravos.

## Nuevo cambio de esta fase
Conexión editorial exacta entre noticia de Gustavo Núñez y boletín del 16/oct/2026, sin crear otro movimiento. Exige fecha, identidad, URL, dirección y contraparte del registro ya presente. No confirma roster activo. Noticias destacadas, secundarias y titulares laterales en ficha general LMB; enlace inverso en Movimientos. Pruebas agregadas; build y comprobación pública pendientes al registrar esta nota.

Siguiente: comprobar Vercel y las fichas; si el boletín no aparece, diagnosticar extracción y fallback. No modificar bandeja editorial ni workflows. Después continuar auditoría de clubes.

## Confirmación de despliegue — 26/nov/2026
- Commit funcional `897c5f82ba9e09871b46b664b0ab370b5e84d13c`: Vercel `dpl_2xR2h1ELPG87CU9uDhjEPjK5uQ7p` READY, production, dominio asignado sin error. Confirmado por consulta directa a Vercel. Queda pendiente verificar el movimiento real y el distintivo editorial en las fichas públicas; READY no equivale a QA visual ni confirma la disponibilidad del boletín.

## QA de producción — 26/nov/2026
- Consulta directa mediante Vercel de `/equipos/lmb/toros?vista=movimientos`, `/equipos/lmb/sultanes?vista=movimientos`, `/equipos/lmb/bravos?vista=movimientos` y `/equipos/lmb/toros`: HTTP 200 en las cuatro rutas.
- Gustavo Adolfo Núñez Castillo: registro visible en Toros como derechos recibidos de Sultanes, y en Sultanes como derechos cedidos a Toros; ambos registros contienen enlace Noticia relacionada hacia el comunicado LMB. Resumen de Toros contiene el movimiento de derechos recibidos.
- Aderlín Rodríguez Sánchez: visible en Sultanes como derechos recibidos de Bravos y en Bravos como derechos cedidos a Sultanes. No se añade una relación editorial de Gustavo al movimiento de Aderlín.
- No se observó el distintivo de cesión en las noticias visibles del Resumen de Toros en esta consulta; el enlace inverso desde Movimientos sí está confirmado. Inspección HTML, no prueba visual manual móvil/escritorio. Pendiente comprobar Tomateros y avanzar con los demás clubes; preservar workflows y bandeja editorial.

## QA Tomateros — 26/nov/2026
- HTTP 200 confirmado en `/equipos/lmp/tomateros` y `/equipos/lmp/tomateros?vista=movimientos` mediante Vercel.
- Resumen: una tarjeta de cuatro integrantes documentados, 22/ago/2026; Robinson Cancel (coach de banca, cambio desde bateo), Gabriel Luckert (pitcheo), Luis Vázquez (bullpen), José Macías (bateo).
- Movimientos: cuatro registros individuales; Robinson Cancel clasificado como cambio de cargo, otros tres como incorporaciones técnicas, no altas de jugadores. Enlaces a comunicado LMP presentes.
- QA de contenido HTML completado para este caso; revisión visual manual y distintivo de noticia no comprobados. Próxima auditoría: clubes LMB/LMP pendientes, contrastar fuente oficial y registros antes de modificar código.

## Auditoría Pericos y Charros — 27/nov/2026
- LMB Pericos: comunicado oficial 6/nov anuncia regreso de Sergio Omar Gastélum para 2027; entrevista 23/nov confirma el mismo nombramiento. Un solo evento con URL primaria y URL relacionada exacta.
- LMP Charros: presentación oficial 14/sep confirma continuidad de Benjamín Gil para 2026–27; ratificación, no contratación nueva ni alta de jugador. Separada de su nombramiento LMB en Diablos.
- No registrar invitados a pretemporada ni jugadores de academia como altas oficiales. Pruebas agregadas; compilación y QA de producción pendientes.

## QA Pericos y Charros — 28/nov/2026
- Commit funcional df967c0: Vercel READY, producción (dpl_HhX3NZniMhKUV3uhPi6xAooTVYBS). HTTP 200 en Resumen y Movimientos de Pericos y Charros. Gastélum y Gil aparecen con fecha y categoría correctas, un evento por equipo.
- La entrevista de Gastélum aparece en titulares laterales sin etiqueta documentada. Se añade el mismo criterio de URL exacta para cuerpo técnico en los titulares laterales de los cuatro componentes LMB/LMP, y de regreso anunciado en los dos LMB. Sin crear eventos adicionales ni alterar navegación externa. Pruebas de regresión agregadas; pendiente nuevo build y comprobación del distintivo en producción. QA visual manual pendiente.

## Auditoría Acereros y Cañeros — 30/nov/2026
- b8aac4f READY en Vercel, producción, alias sin error. Resumen Pericos HTTP 200; la entrevista ya no apareció entre titulares, distintivo pendiente de observación.
- Acereros y Leones: HTTP 200 en ambas vistas Movimientos; Andretty Cordero Medina, 19/nov, cesión definitiva Acereros → Leones, dirección y contraparte correctas, un registro por ficha. Se conserva el boletín del 19/nov en el conjunto histórico para no perderlo por ventana reciente.
- Cañeros: comunicado LMP del 24/jun/2026 confirma ratificación de Chris Coste para 2026–27; faltaba evento independiente. El historial público registra interinato en boletín mixto del 18/dic/2025; no se modifica ni duplica ese registro. Se añade ratificación y pruebas. El comunicado de cuerpo técnico del 17/sep devolvió 403 al abrirse, no se añaden coaches no corroborados. Pendientes build, QA de ratificación y análisis de clasificación de boletines mixtos.

## QA Cañeros y clasificación mixta — 30/nov/2026
- 141f028 READY en producción, alias sin error; Movimientos Cañeros HTTP 200 y Chris Coste visible como Ratificación oficial de 24/jun/2026, con fuente LMP.
- Clasificador compartido LMP: detecta cambios técnicos explícitos junto a operaciones de jugadores en cláusulas separadas; el registro mixto conserva descripción, fecha y fuente originales, sin inventar entradas independientes ni asignar una dirección de transferencia a todo el boletín. Menciones incidentales a un mánager no disparan categoría técnica. Caso Cañeros 18/dic/2025 usado como prueba; cinco regresiones agregadas. Pendiente build y QA de producción; detección conservadora, no exhaustiva de todas las variantes lingüísticas.

## Desglose individual de movimientos — 01/dic/2026
- Componente compartido para LMP, LMB (incluye Unión Laguna) y MLB; nombres, roles y acciones explícitas, grupos Jugadores/Cuerpo técnico, texto completo y enlaces oficiales conservados. MLB usa jugador y dirección estructurados del registro; no inventa participantes adicionales. LMB exige dirección verificada para cesiones; LMP caso mixto Cañeros con cuatro personas. Casos ambiguos conservan presentación original. No modifica datos, workflows ni bandeja editorial. Pruebas agregadas; build y QA pendientes. Parser inicial conservador, no cubre todas las listas o variantes de redacción.

## Corrección de compilación — 01/dic/2026
- 7a2ea42: Vercel ERROR TS2322 en app/equipos/mlb/[id]/page.tsx: dirección estructurada MLB admite null; el componente compartido no. Las 288 regresiones de noticias y las otras suites previas a TypeScript pasaron. Se admite null en el contrato del parser, conservando el comportamiento sin dirección explícita. Pendiente confirmar nuevo READY y QA de las tres ligas.

## QA y listas de jugadores — 01/dic/2026
- 9727cad READY producción; HTTP 200 en Yankees, Acereros y Cañeros. Desglose presente en 24/25, 2/12 y 9/51 registros respectivamente. Boletín Cañeros 18/dic/2025 fuera de ventana API actual (50 registros), no comprobable en vivo; prueba previa conserva cuatro nombres. El caso real 16/oct/2026 muestra solo dos de seis nombres; se amplía parser compartido de listas explícitas y gerundio de sustitución, sin inferir cargos ni acciones ambiguas. Cuatro regresiones añadidas; pendiente nuevo build y QA. No se modifica pizarra ni workflows.

## QA listas y primer archivo histórico LMP — 01/dic/2026
- 906d500 READY en producción. Cañeros HTTP 200; 30/51 registros con desglose frente a 9/51 antes. Boletín del 16/oct/2026 contiene los seis nombres con acciones correctas.
- Agrupación visual por operación en componente compartido de tres ligas; se elimina título redundante en LMP cuando hay desglose. Se crea archivo inicial por club con el boletín Cañeros 18/dic/2025 previamente observado en la ficha oficial, y se combina con la ventana reciente sin duplicar fecha/texto normalizado. El archivo queda disponible si falla la API. Cinco pruebas agregadas. No constituye captura automática ni historial completo; pendiente automatización de persistencia, build y validación pública. Sin cambios en workflows, pizarra ni bandeja editorial.

## Captura acumulativa LMP — 01/dic/2026
- 13c8f3a READY en producción; Cañeros HTTP 200, 52 registros, boletín recuperado 18/dic/2025 con cuatro protagonistas, y seis jugadores del 16/oct/2026 ordenados sin título redundante.
- Se añade script `npm run capture:lmp-history` (simulación por defecto), `npm run capture:lmp-history -- --write` para actualizar archivo JSON versionado. Consulta diez clubes, valida fechas/texto, conserva registros previos ante errores por club, deduplica, escribe mediante reemplazo de archivo y protege contra cambios concurrentes detectables. El perfil consume archivo JSON y semilla previa. Cinco pruebas añadidas al build. No requiere nuevos servicios ni credenciales. Archivo inicial vacío salvo semilla existente; captura real, commit de datos y programación aún pendientes. No se modifican workflows ni permisos.

## Compatibilidad Node.js del archivo — 01/dic/2026
- c2c6e0b ERROR en Vercel: Node.js 24.22.3 requiere atributo type: json al importar el archivo desde una prueba ESM. Se añade el atributo explícito sin cambiar datos ni reglas de captura. Pendiente confirmar READY y primera consulta directa de los diez clubes.

## Primera captura de historial desde fichas públicas — 01/dic/2026
- a384672 READY. El conector Vercel no puede acceder directamente a api.lmp.mx (rechaza URL ajena al despliegue). Se recuperan solamente registros de las fichas públicas de producción en estilo original, con enlace «Consultar registro oficial LMP», fecha válida y párrafo completo único; se excluyen anuncios técnicos con fuente separada. Son descripciones presentadas/localizadas por Diamante MX, no respuesta JSON original. Se conservan por club con deduplicación fecha/texto y sin reemplazar históricos existentes.
- Resultados: [{"club":"aguilas","status":200,"cards":52,"candidates":50,"captured":50,"rejected":0,"added":50,"total":50,"oldest":"2025-12-03"},{"club":"naranjeros","status":200,"cards":55,"candidates":50,"captured":50,"rejected":0,"added":50,"total":50,"oldest":"2025-12-20"},{"club":"yaquis","status":200,"cards":51,"candidates":50,"captured":50,"rejected":0,"added":50,"total":50,"oldest":"2025-11-26"},{"club":"caneros","status":200,"cards":52,"candidates":51,"captured":51,"rejected":0,"added":51,"total":51,"oldest":"2025-12-18"},{"club":"tomateros","status":200,"cards":54,"candidates":50,"captured":50,"rejected":0,"added":50,"total":50,"oldest":"2025-12-02"},{"club":"venados","status":200,"cards":51,"candidates":50,"captured":50,"rejected":0,"added":50,"total":50,"oldest":"2025-12-12"},{"club":"jaguares","status":200,"cards":51,"candidates":50,"captured":50,"rejected":0,"added":50,"total":50,"oldest":"2025-12-22"},{"club":"charros","status":200,"cards":51,"candidates":50,"captured":50,"rejected":0,"added":50,"total":50,"oldest":"2025-12-20"},{"club":"mayos","status":200,"cards":51,"candidates":50,"captured":50,"rejected":0,"added":50,"total":50,"oldest":"2024-12-01"},{"club":"algodoneros","status":200,"cards":50,"candidates":50,"captured":50,"rejected":0,"added":50,"total":50,"oldest":"2025-12-23"}]. Total añadido al JSON: 501. Pendiente verificar nuevo build y ausencia de duplicados en producción. Captura manual mediante conector, no automatización periódica. Sin cambios en workflows, permisos ni servicios de pago.

## Corrección de regresiones para archivo acumulativo — 01/dic/2026
- 04d8bd0: ERROR en Vercel porque la prueba del archivo inicial esperaba exactamente un registro de Cañeros. Se verifica la existencia única del boletín histórico por fecha y protagonistas, deduplicación y persistencia respecto al tamaño actual, aislamiento por club y mínimo de 501 registros sin duplicados en los diez clubes. JSON original no modificado. Pendiente confirmar READY y QA público; automatización periódica aún no habilitada.

## Infraestructura histórica LMB y MLB e indicador — 01/dic/2026
- aba6908 READY; auditoría pública LMP 10/10 HTTP 200, 524 movimientos del registro, 17 anuncios técnicos, cero duplicados exactos fecha/texto. 501 registros persistidos; 23 visibles adicionales pendientes de captura.
- Se crean archivos JSON iniciales LMB y MLB, integración en lectores existentes, combinación de operaciones recientes e históricas y deduplicación por identidad de fuente/fecha/texto. LMB preserva operaciones distintas de un boletín; MLB conserva campos estructurados y los registros guardados si falla la fuente. Se agrega indicador de archivo en las tres ligas, con cantidades reales y fecha solo si consta en metadatos. No se afirma una ejecución automática sin registro. Tres regresiones añadidas. Archivos LMB/MLB vacíos inicialmente, captura y programación pendientes. Sin modificaciones a workflows ni permisos. Pendiente build y QA.

## Captura LMB, bloque 1 — 01/dic/2026
- 0ca7aef READY. Captura de cinco perfiles públicos, solo boletines de reserva completos con fuente oficial y dirección explícita. Textos localizados de Diamante MX, no descarga directa del boletín. Se conserva historial por URL, fecha y descripción. Resultados: [{"club":"algodoneros","cards":16,"excluded":0,"rejected":0,"added":16,"total":16},{"club":"tecos","cards":8,"excluded":0,"rejected":0,"added":8,"total":8},{"club":"acereros","cards":12,"excluded":0,"rejected":0,"added":12,"total":12},{"club":"caliente","cards":14,"excluded":0,"rejected":1,"added":13,"total":13},{"club":"charros","cards":13,"excluded":0,"rejected":0,"added":13,"total":13}]. No se registra fecha global hasta completar la liga. Pendiente QA y bloques restantes. Sin cambios a workflows o permisos.

## Captura LMB, bloque 2 — 01/dic/2026
- fe0a0c1 READY. Captura de Rieleros, Saraperos, Sultanes, Toros y Diablos Rojos desde fichas públicas, únicamente boletines completos de reserva con fuente oficial y dirección explícita cuando visible. Textos localizados de Diamante MX. Deduplicación por URL, fecha y descripción. Resultados: [{"club":"rieleros","cards":18,"excluded":0,"rejected":0,"added":18,"total":18},{"club":"saraperos","cards":16,"excluded":1,"rejected":0,"added":15,"total":15},{"club":"sultanes","cards":11,"excluded":0,"rejected":0,"added":11,"total":11},{"club":"toros","cards":12,"excluded":0,"rejected":0,"added":12,"total":12},{"club":"diablos-rojos","cards":9,"excluded":1,"rejected":0,"added":8,"total":8}]. Acumulado LMB: 126. Fecha global pendiente hasta completar cobertura. Sin cambios a workflows o permisos; pendiente QA y bloques 3–4.

## Captura LMB, bloque 3 — 01/dic/2026
- 1db7075 READY. Captura de El Águila, Guerreros, Leones, Pericos y Piratas desde fichas públicas, únicamente boletines completos de reserva con fuente oficial y dirección explícita cuando visible. Textos localizados de Diamante MX. Deduplicación por URL, fecha y descripción. Resultados: [{"club":"el-aguila","cards":10,"excluded":0,"rejected":0,"added":10,"total":10},{"club":"guerreros","cards":13,"excluded":2,"rejected":0,"added":11,"total":11},{"club":"leones","cards":16,"excluded":1,"rejected":0,"added":15,"total":15},{"club":"pericos","cards":9,"excluded":1,"rejected":0,"added":8,"total":8},{"club":"piratas","cards":10,"excluded":0,"rejected":0,"added":10,"total":10}]. Acumulado LMB: 180. Fecha global pendiente hasta completar cobertura. Sin cambios a workflows o permisos; pendiente QA y bloque 4.

## Captura LMB, bloque 4 y revisión Durango — 01/dic/2026
- 02bc2a1 READY. Captura de Tigres, Bravos, Olmecas, Dorados y Conspiradores; reconsulta de Durango para revisar el registro omitido. Solo boletines completos de reserva con fuente oficial; intercambio explícito conservado sin inventar dirección. Textos localizados de Diamante MX. Deduplicación por URL, fecha y descripción. Resultados: [{"club":"tigres","cards":18,"excluded":0,"rejected":0,"added":18,"total":18},{"club":"bravos","cards":11,"excluded":0,"rejected":0,"added":11,"total":11},{"club":"olmecas","cards":12,"excluded":0,"rejected":0,"added":12,"total":12},{"club":"dorados","cards":21,"excluded":1,"rejected":0,"added":20,"total":20},{"club":"conspiradores","cards":17,"excluded":0,"rejected":0,"added":17,"total":17},{"club":"caliente","cards":14,"excluded":0,"rejected":0,"added":1,"total":14}]. Acumulado LMB: 259 en 20 clubes. Pendiente QA, resolver rechazos si existen y configurar automatización. No se registra ejecución automática ni fecha global sin validar. Sin cambios a workflows o permisos.
