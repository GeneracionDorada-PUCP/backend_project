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
3. **Resultados por estudiante y competencia (A3 + PV-05)** — `ProveedorResultadosCompetenciaPrisma`
   usa los estados de A3 (`CALIFICADO`, `PENDIENTE`, `EXONERADO_SIN_NOTA`, `NO_VERIFICABLE`):
   - una hoja cubierta por exoneración `APLICA` no exige nota;
   - si todas las hojas están exoneradas → `EXONERADO_SIN_NOTA` (no bloquea);
   - cobertura `NO_VERIFICABLE` → no es exoneración válida (bloquea);
   - evidencia sin nota (o sin nivel de logro en régimen cualitativo) → `PENDIENTE` (bloquea).
   No calcula promedios ni crea otra consolidación. Es provisional hasta que el motor de A3
   (`ConsolidacionNotasService`) llegue a develop: entonces solo se cambia el enlace del token
   `PROVEEDOR_RESULTADOS_COMPETENCIA` en el módulo.
4. **Reglas de PV-02 que se conservan** — docente titular, periodo `ABIERTO`, mismo año escolar,
   idempotencia (una asignación ya FINALIZADA responde 200 sin cambiar autor ni fecha).

## Concurrencia

`finalizar` corre en una transacción `READ COMMITTED` con `lock_timeout = 5s` y toma
`bloquearAsignacionPeriodo(…, 'UPDATE')` (advisory lock 3909 sobre `asignacion:periodo` +
`FOR UPDATE`) **antes** de validar. Entregables y calificaciones toman el mismo advisory lock y
rechazan escribir si la asignación ya está FINALIZADA, así que ninguna nota u hoja cambia entre la
validación y el registro. La clave primaria compuesta evita filas duplicadas; P2002, P2028,
P2034, 55P03 y 40P01 se responden como 409.

## Fuera de alcance

El cierre general del bimestre por el Director (A5) no se implementa aquí.

## Pruebas

- `dominio/validacion-finalizacion.spec.ts`: reglas puras de clasificación y motivos.
- `aplicacion/finalizacion-asignacion-periodo.service.spec.ts`: competencias sin hojas, notas
  pendientes, exoneración válida, NO_VERIFICABLE, configuración INCOMPLETA, NO_EVALUABLE,
  idempotencia, dos solicitudes concurrentes y mapeo de errores de concurrencia.
- El rechazo de escrituras después de FINALIZADO está cubierto en los specs de entregables y
  calificaciones.
