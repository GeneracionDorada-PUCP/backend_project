# PV-05 — Autorizaciones de exoneración

## Fuente de verdad

La fuente administrativa es `exoneracion`. Las banderas `ficha_complementaria.exoneracion_religion`
y `ficha_complementaria.exoneracion_educacion_fisica` no se convierten automáticamente en
autorizaciones. `evidencia.estado = EXONERADO` tampoco constituye autorización por sí solo.

## Modelo

Cada registro se vincula a una `matricula` y un `area_curricular`. El alcance es uno de:

- `AREA`: cubre el área completa.
- `COMPETENCIA`: requiere `competenciaId` del mismo área.
- `ENTREGABLE`: requiere `entregableId` perteneciente al mismo año, sección y área.

Los estados son `PENDIENTE`, `AUTORIZADA`, `RECHAZADA` y `REVOCADA`. La base protege las fechas,
la coherencia del alcance y la unicidad de `(matricula, claveAlcance, fechaInicio)`.

## Endpoints

Todos requieren JWT y roles `Director` o `Administrador`.

```text
POST  /api/exoneraciones
GET   /api/exoneraciones/matricula/:matriculaId
GET   /api/exoneraciones/cobertura?matriculaId=&entregableId=&periodoAcademicoId=
PATCH /api/exoneraciones/:id/autorizar
PATCH /api/exoneraciones/:id/rechazar
PATCH /api/exoneraciones/:id/revocar
```

El `POST` crea siempre `PENDIENTE`; nunca autoriza automáticamente. La operación de cobertura
devuelve `APLICA`, `NO_APLICA` o `NO_VERIFICABLE`.

## Regla temporal

Para devolver `APLICA`, la vigencia debe cubrir todo el período (`fechaInicio <= periodo.inicio`
y `fechaFin >= periodo.fin`, o sin fecha de fin). Una vigencia que solo intersecta parcialmente
el período devuelve `NO_VERIFICABLE`, porque el modelo actual de `entregable` no tiene una fecha
de evaluación verificable. `fecha_creacion`, `fecha_registro`, `fecha_limite` y la fecha actual
no se usan como sustitutos.

### Contrato pendiente de A2

A2 debe proporcionar una fecha de evaluación explícita por actividad/evidencia, por ejemplo
`fechaEvaluacion`, persistida y asociada al entregable o a la evidencia. Sin ese dato no se
pueden resolver de forma segura autorizaciones parciales.

## Consumidores

A3 debe excluir evidencias solo cuando la cobertura sea `APLICA`; `NO_VERIFICABLE` no debe
convertirse en cero ni en nivel `C`. A4 puede usar la misma operación para validar cobertura
antes de finalizar. A5 puede consultar el listado para mostrar estado, alcance y vigencia.

Esta entrega no modifica PV-01, PV-02 ni PV-04.
