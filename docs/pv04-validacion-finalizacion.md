# A4 · Validación de finalización de curso por bimestre (AC-H25 / RC-CIE-01)

Extiende el servicio de PV-02 (`FinalizacionAsignacionPeriodoService`, estados `EN_PROCESO` /
`FINALIZADO`) sin reemplazarlo. Un docente titular solo puede pasar su curso a `FINALIZADO` en
un bimestre si la información académica está completa.

## Endpoints (rol DOCENTE)

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/asignaciones-curso/:asignacionId/periodos/:periodoId/estado` | Estado actual (PV-02). |
| GET | `/asignaciones-curso/:asignacionId/periodos/:periodoId/validacion-finalizacion` | Vista previa de solo lectura: estado + `validacion` (motivos y resumen). `validacion` es `null` si ya está FINALIZADO. |
| POST | `/asignaciones-curso/:asignacionId/periodos/:periodoId/finalizar` | Finaliza. Repite la validación dentro de la transacción. |

Errores: 403 (no es titular / sin perfil docente), 404 (asignación o periodo inexistente),
409 (periodo no ABIERTO, años distintos, concurrencia o **finalización bloqueada**), 400 (UUID inválido).

Cuando la finalización se bloquea por motivos académicos la respuesta es 409 con:

```json
{
  "statusCode": 409,
  "message": "No se puede finalizar el curso todavía. …",
  "codigo": "FINALIZACION_BLOQUEADA",
  "detalle": {
    "puedeFinalizar": false,
    "esEvaluable": true,
    "estadoConfiguracion": "CONFIGURADA",
    "motivos": [
      { "codigo": "NOTA_PENDIENTE", "estudiante": "Pérez Soto, Ana",
        "competencia": "Resuelve problemas…", "hojas": ["Práctica 1"], "mensaje": "…" }
    ],
    "resumen": { "estudiantes": 30, "competencias": 4, "resultados": 120, "calificados": 118,
                 "exonerados": 1, "pendientes": 1, "noVerificables": 0 }
  }
}
```

Códigos de motivo: `CONFIGURACION_INCOMPLETA`, `COMPETENCIA_SIN_HOJAS`, `NOTA_PENDIENTE`,
`EXONERACION_NO_VERIFICABLE`.

## Pasos de validación

1. **Competencias exigibles (A1 / PV-04)** — `ProveedorCompetenciasExigiblesPv04` delega en
   `CompetenciasExigiblesService`.
   - `CONFIGURADA`: continúa.
   - `INCOMPLETA`: bloquea e indica qué falta (observaciones de PV-04). También se trata como
     incompleta la falta de régimen de evaluación del año escolar.
   - `NO_EVALUABLE`: no exige hojas ni notas por competencia; se mantienen las demás reglas.
2. **Cobertura de hojas (A2)** — `ValidadorCoberturaHojasPrisma`: hoja = entregable vigente sin
   hijos vigentes; la competencia es la propia o la heredada del ancestro más cercano. Cada
   competencia exigible necesita al menos una hoja en el bimestre.
3. **Resultados oficiales de A3** — `ProveedorResultadosCompetenciaA3` consume
   `ConsolidacionNotasService.consultarResultadosOficiales(tx, asignacion, periodo)`. A4 no
   calcula notas, promedios ni exoneraciones: solo decide con los estados oficiales.
   - `CALIFICADO` y `EXONERADO_SIN_NOTA` no bloquean.
   - `PENDIENTE` bloquea e identifica estudiante y hojas sin nota (o borradores por habilitar).
   - `NO_VERIFICABLE` bloquea: no es una exoneración válida.
   Las exoneraciones las resuelve PV-05 (`resolverCoberturaExoneracion`) para los tres alcances:
   `AREA`, `COMPETENCIA` (incluida la competencia heredada del padre) y `ENTREGABLE` (la hoja o
   cualquiera de sus ancestros). Una autorización que solo cubre parte del periodo es
   `NO_VERIFICABLE`. A3 consulta la cobertura por lote dentro de la misma transacción.
4. **Reglas de PV-02 que se conservan** — docente titular, periodo `ABIERTO`, mismo año escolar,
   idempotencia (una asignación ya FINALIZADA responde 200 sin cambiar autor ni fecha).

## Concurrencia y persistencia oficial

`finalizar` corre en una transacción `READ COMMITTED` con `lock_timeout = 5s` y toma
`bloquearAsignacionPeriodo(…, 'UPDATE')` (advisory lock 3909 sobre `asignacion:periodo` +
`FOR UPDATE`) **antes** de validar. Entregables, calificaciones y el guardado de A3 toman el mismo
advisory lock y rechazan escribir si la asignación ya está FINALIZADA, así que ninguna nota u hoja
cambia entre la validación y el registro. Si la validación pasa, en la misma transacción se
persisten como oficiales (`persistirResultadosOficiales` de A3, en `nota_competencia_periodo`)
exactamente los resultados validados y luego se registra `FINALIZADO`. Desde ese momento
`consultarResultadosOficiales` devuelve lo persistido, que es lo que consulta A5. La clave
primaria compuesta evita filas duplicadas; P2002, P2028, P2034, 55P03 y 40P01 se responden como 409.

**Requisito de base de datos:** la migración de A3 `20261031190000_pv01_consolidacion_notas`
debe estar aplicada (`npx prisma migrate deploy`). Sin ella, leer o guardar resultados oficiales
falla porque faltan `nota_competencia_periodo.estado` y `valor_numerico`. No usar
`prisma db pull` para "arreglarlo": reescribiría `schema.prisma` desde la base y quitaría esas
columnas del código.

## Fuera de alcance

El cierre general del bimestre por el Director (A5) no se implementa aquí.

## Pruebas

- `dominio/validacion-finalizacion.spec.ts`: decisión y mensajes sobre los estados oficiales.
- `aplicacion/finalizacion-asignacion-periodo.service.spec.ts`: competencias sin hojas, notas
  pendientes, exoneración válida, NO_VERIFICABLE, configuración INCOMPLETA, NO_EVALUABLE,
  persistencia oficial antes de FINALIZADO (y ninguna si se bloquea), idempotencia, dos
  solicitudes concurrentes y mapeo de errores de concurrencia.
- `consolidacion-notas.service.spec.ts` (A3): contrato oficial calculado/persistido, detalle de
  hojas pendientes y no verificables, cobertura por lote con competencia heredada y ancestros.
- `exoneraciones/dominio/cobertura-exoneracion.spec.ts` (PV-05): los tres alcances, parciales
  NO_VERIFICABLE y consulta por lote.
- El rechazo de escrituras después de FINALIZADO está cubierto en los specs de entregables y
  calificaciones.
