# Diamante MX — contrato de resultados de ejecución y alertas (propuesta v1)

Estado: diseño, no implementado como transporte ni consumidor. Fecha: 2026-12-05.
Objetivo: terminar la validación de capturas antes de desarrollar el Control Center móvil. Conservar las tareas existentes hasta validar un canal externo de extremo a extremo.

## Separación de responsabilidades

- Capturas: LMP 08:00 (10 clubes), LMB 08:30 (20), MLB 09:00 (30); auditoría 09:30, zona America/Mexico_City. No cambiar horarios ni instrucciones durante la primera comprobación MLB del 06/dic.
- Históricos de movimientos y rama piloto de alias permanecen independientes de los resultados operativos.
- Un resultado de ejecución no es un movimiento, una aprobación de alias ni una orden de escritura. No crear commits de movimientos para indicar que no hubo novedades.
- Raymarik recibirá resultados por un canal autenticado aún por decidir; el notificador local de Telegram será reutilizable previa validación, sin publicar claves ni abrir Lenovo a Internet.
- No considerar la app móvil un requisito para validar la captura ni el canal Telegram.

## Campos mínimos propuestos

| Campo | Tipo / reglas |
|---|---|
| schemaVersion | Entero 1 |
| project | diamante-mx |
| task | lmp-capture, lmb-capture, mlb-capture, audit |
| runId | Identificador opaco de ejecución real, único por tarea |
| scheduledAt, startedAt, finishedAt | ISO 8601 con zona; startedAt/finishedAt null cuando no comprobados |
| outcome | success, partial, failed, blocked, unknown |
| coverage | Para captura: expected, verified, failed, pending (enteros), más IDs de clubes verificados y pendientes; no contar dos veces un club. Para auditoría, null y checks explícitos |
| records | Para captura: added, archiveTotal, persisted (null si desconocido); cero solo cuando comprobado |
| repository | HEAD observado, commit de escritura o null, blob histórico o null |
| deployment | commit, estado READY/ERROR/BUILDING/QUEUED/unknown, identificador o null; no inferir READY de un commit distinto |
| checks | Lista de verificaciones con nombre, estado pass/warn/fail/unknown y evidencia sanitizada |
| issues | Lista de código, alcance, explicación corta; no tokens, URLs privadas, cabeceras ni credenciales |
| aliasDiagnostic | Para MLB: status not-run/verified/review/blocked, proposed, approved, applied, conflicts (null si no comprobados) |
| source | scheduled/manual; una revisión manual no sustituye ejecución programada |

Reglas: success de captura solo con todos los clubes verificados, conciliación comprobada y persistencia confirmada si hay cambios. Sin cambios es éxito válido únicamente con cobertura y conciliación completas. Un trabajo cuyo runtime dice completed puede ser partial o blocked funcionalmente. Sin prueba de recepción del resultado se conserva unknown; no fabricar runId ni fechas. La ausencia de commit de movimientos no prueba ausencia de novedades. AliasDiagnostic no altera outcome de una captura ordinaria válida; 0 aprobaciones/aplicaciones sigue siendo la regla vigente del piloto.

## Política de alertas propuesta

| Condición | Acción |
|---|---|
| Resultado parcial, fallido o bloqueado | Alerta individual con cobertura, código y siguiente acción |
| Falta de resultado tras la ventana de gracia | Alerta de ejecución no comprobada; no afirmar que el servidor cayó |
| Vercel ERROR o divergencia de commit | Alerta separada |
| Integridad histórica, colisión o deriva del piloto | Revisión; no aplicar fusiones |
| Todas las capturas y auditoría correctas | Un resumen consolidado posterior a auditoría |
| Recuperación tras incidente | Notificar una vez cuando exista evidencia nueva |

Deduplicación por proyecto+tarea+runId+tipo de incidente; una notificación de ausencia usa la ocurrencia programada como identidad. Conservar fecha de entrega, intentos y respuesta de Telegram sanitizada. No marcar entregado hasta respuesta positiva; una respuesta positiva de API no demuestra que la usuaria leyó el mensaje. La recepción en celular se confirmará en prueba controlada. Definir gracia, reintentos acotados, retención y autenticar productor/consumidor antes de activación. No habilitar un endpoint público sin autenticación, ni modificar Healthchecks de heartbeat/backup existentes.

## Criterios de cierre

1. Observar captura MLB programada 06/dic 09:00 con nueva configuración; registrar cobertura y resultado real. Si falla, diagnosticar sin aprobar alias.
2. Resolver integración operativa de alias separadamente: aprobación explícita autenticada, protección de concurrencia verificable, manifiesto reversible en copia, autorización específica antes de escritura.
3. Acordar transporte y validar productor/consumidor con casos sintéticos: éxito con/sin novedades, cobertura parcial, ausencia, duplicación, error de despliegue y fallo de entrega.
4. Probar entrega real Telegram sin divulgar secretos, verificar recepción y recién entonces decidir reducción de avisos ChatGPT. No afirmar que se eliminará historial interno de tareas.
5. Después de cerrar Diamante MX, coordinar interfaz móvil privada con proyecto Raymarik. Mostrar estados desconocidos/desactualizados; evitar falso verde.
