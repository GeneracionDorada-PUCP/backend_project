# Integración académica A1–A4 — iteración 2

Fecha de auditoría: 2026-11-01. Rama temporal: `integration/academico-iter2`, creada desde `origin/develop` en `4e2f8fe`.

## Resultado ejecutivo

La integración es compilable y los tests unitarios pasan, pero no está lista para PR ni demuestra el flujo end-to-end. A3 y A4 fueron incorporados de forma selectiva. A1 no se fusionó completo porque su único commit (`067402a`) parte de una base antigua y su `schema.prisma` elimina entidades y contratos ya presentes de PV-02, PV-04 y PV-05, sin incluir una migración compatible. A2 ya estaba en `origin/develop` mediante `b3a8ed2` y los commits anteriores de entregables.

## Inventario de ramas

| Responsable | Rama origen | Merge-base con `origin/develop` | Decisión |
|---|---|---|---|
| A1 | `origin/feature/regimen-evaluacion-ac-h22-h23` | `68ba4f9` | No fusionar íntegra; requiere rebase/selección y migración. |
| A2 | `origin/feature/ac-h09-h10-asociacion-competencias` y trabajo histórico de entregables | El tip `b3a8ed2` ya está contenido en `origin/develop` | Ya incorporada; auditar contrato, no repetir cherry-pick. |
| A3 | `origin/feat/pv01-consolidacion-notas` | `5802069` | Incorporados `b3aafd6` y `789e2b1`. Se excluyeron asistencia, autenticación, auditoría y horarios. |
| A4 | `origin/feat/a4-validacion-finalizacion-curso` | `fca95ed` | Incorporado `ac521bb`, posterior a `c0e8811`; se conservó PV-02 y se agregaron adaptadores. |
| PV-02/PV-04/PV-05 | `origin/feat/pv02-*`, `origin/feat/pv04-*`, `origin/feat/exoneraciones-autorizacion` | Ya contenidos en `origin/develop` | No se duplicaron. |

`git fetch origin` no pudo actualizar `.git/FETCH_HEAD` por permisos del checkout. Las referencias remotas existentes fueron auditadas y coincidían con `origin/develop` en `4e2f8fe`. No se hizo push, PR, migración, seed ni escritura contra RDS.

## Estado por integrante

### A1 — configuración académica

- **Implementado en develop:** régimen cualitativo/cuantitativo, tabla de equivalencias, validación de rangos y bloqueo por año con notas/evidencias/actas; ver [configuracion-evaluacion.service.ts](../src/modules/academico/configuracion-evaluacion/aplicacion/configuracion-evaluacion.service.ts).
- **Parcial:** el commit A1 propone vigencia por año de componentes (`anio_inicio`, `anio_fin`, eliminación lógica), bloqueo más estricto y cambio de `idStep` de 3 a 4. No se integró porque su esquema también elimina `estado_asignacion_periodo`, revierte `POR_ABRIR` y elimina relaciones/migraciones de PV-02/PV-05. Además no aporta migración propia.
- **Pendiente/bloqueante:** rebasar A1 sobre `origin/develop`, conservar todo el esquema vigente, definir la migración de vigencia y acordar con frontend si el último paso es 3 o 4. No se debe cambiar esa regla durante esta integración.
- **Pruebas:** existen pruebas de equivalencias y configuración; faltan pruebas específicas de vigencia por año, modificación retroactiva, bloqueo PV-07 con cada fuente de uso y contrato de `idStep`.

### A2 — entregables y cobertura

- **Correcto en develop:** jerarquía de entregables, hojas, competencia propia/heredada, publicación e inmutabilidad, período/año, transacción y bloqueo PV-02; ver [entregables.service.ts](../src/modules/academico/entregables/aplicacion/entregables.service.ts) y [transaccion-entregables.ts](../src/modules/academico/entregables/aplicacion/transaccion-entregables.ts).
- **Correcto/parcial:** PV-04 expone `CONFIGURADA`, `NO_EVALUABLE` e `INCOMPLETA`; la cobertura de A4 reconoce la competencia heredada. La fecha disponible es `fecha_limite` de entregable; no existe un contrato separado de fecha verificable de evaluación para A2.
- **Pendiente:** prueba de integración con los cuatro bimestres, cobertura de hojas por cada competencia exigible, herencia multinivel y exoneración parcial con fecha de evaluación. La cobertura de A4 debe reutilizar un servicio A2 compartido, no una segunda implementación.
- **Pruebas disponibles:** `entregables.service.spec.ts`, `entregables-integridad.spec.ts` y `transaccion-entregables.spec.ts`.

### A3 — calificaciones/consolidación

- **Incorporado:** `b3aafd6` y `789e2b1`, como commits locales `f0c6528` y `0eeabf1`. Se agregó consulta, previsualización y guardado de consolidación por matrícula/competencia/período; régimen cuantitativo/cualitativo; competencias exigibles; exoneraciones; estados `PENDIENTE`, `CALIFICADO`, `EXONERADO_SIN_NOTA` y `NO_VERIFICABLE`; bloqueo PV-02; y persistencia oficial en `nota_competencia_periodo`.
- **Correcto:** no se usa cero ni nivel ficticio para pendientes/exonerados; la migración [20261031190000_pv01_consolidacion_notas](../prisma/migrations/20261031190000_pv01_consolidacion_notas/migration.sql) hace opcional el nivel y agrega estado/valor numérico.
- **Error importante:** A4 no consume `ConsolidacionNotasService`; usa `ProveedorResultadosCompetenciaPrisma`, que vuelve a calcular completitud desde evidencias. La propia clase documenta que es provisional. Falta adaptar el servicio A3 al puerto compartido `consultarResultados` o definir una vista/DTO oficial común. Esto viola el contrato de servicio reutilizable y puede producir divergencia entre resultado oficial y finalización.
- **Pruebas:** `consolidacion-notas.service.spec.ts` y `consolidacion-notas.spec.ts`; faltan pruebas con base aislada que verifiquen persistencia, concurrencia y lectura posterior por A4.

### A4 — finalización

- **Incorporado:** `ac521bb` como `a736367`; conserva docente titular, período abierto, año coincidente, idempotencia, bloqueo transaccional y bloqueo posterior de escrituras.
- **Correcto/parcial:** valida `INCOMPLETA`, hojas por competencia, pendientes, exoneraciones y `NO_VERIFICABLE`; expone `GET .../validacion-finalizacion` y `POST .../finalizar`; ver [finalizacion-asignacion-periodo.service.ts](../src/modules/academico/finalizacion-asignacion-periodo/aplicacion/finalizacion-asignacion-periodo.service.ts).
- **Error importante:** [proveedor-resultados-competencia.prisma.ts](../src/modules/academico/finalizacion-asignacion-periodo/infraestructura/proveedor-resultados-competencia.prisma.ts) solo preconsulta exoneraciones de alcance `AREA`. Si una autorización vigente es por `COMPETENCIA` o `ENTREGABLE`, no entra al conjunto `conExoneracion` y la cobertura puede quedar como `NO_APLICA`.
- **Pendiente bloqueante antes del PR:** reemplazar el adaptador duplicado por el contrato oficial A3 y cubrir los tres alcances de PV-05. Añadir prueba transaccional que demuestre que una escritura concurrente no pasa entre validación y `FINALIZADO`.
- **Pruebas:** pruebas de servicio, dominio y bloqueo pasan; faltan pruebas de integración de cobertura, exoneraciones por alcance, persistencia oficial y bloqueo posterior.

## Contratos entre responsables

| Enlace | Productor y método real | Estructura | Consumidor | Resultado |
|---|---|---|---|---|
| A1 → A2 | `CompetenciasExigiblesService.consultar(asignacionCursoId)` | `estadoConfiguracion`, `esEvaluable`, `competencias`, `observaciones` | `EntregablesService` y `ProveedorCompetenciasExigiblesPv04` | Compatible para PV-04; A1 nuevo contrato de vigencia por año aún falta. |
| A2 → A3 | `EntregablesService` consulta entregables; A3 consulta directamente `entregable` y hereda competencia | No hay DTO interno compartido de hojas/cobertura | `ConsolidacionNotasService.calcular` | Funciona por acceso directo, pero falta contrato reusable de hojas y fecha verificable. |
| A3 → A4 | A3 expone `ConsolidacionNotasService.consultar/previsualizar/guardar`; A4 espera `ProveedorResultadosCompetencia.consultarResultados(tx, contexto, hojas)` | DTOs incompatibles: A3 devuelve `ConsolidacionNotasRespuesta`; A4 recibe estado por estudiante/competencia | `FinalizacionAsignacionPeriodoService` | **Falta contrato**; el adaptador actual duplica lógica. Responsable: A3+A4. |
| A4 → PV-02 | `FinalizacionAsignacionPeriodoService.finalizar` y `bloquearAsignacionPeriodo` | estado `EN_PROCESO/FINALIZADO`, actor y fecha | Calificaciones y entregables mediante `asegurarAsignacionPeriodoNoFinalizada` | Compatible y transaccional en código; falta prueba real en base aislada. |

## Integración y conflictos

Commits de la rama temporal:

1. `f0c6528` — cherry-pick funcional de `b3aafd6` (A3), conservando `ExoneracionesModule` y agregando `ConsolidacionNotasModule`.
2. `0eeabf1` — cherry-pick de `789e2b1` (mejora A3 y migración PV-01).
3. `a736367` — cherry-pick de `ac521bb` (A4 posterior).

No se incorporó el commit A1 por conflicto de esquema/reglas. A2 y los contratos PV-02/PV-04/PV-05 ya estaban en la base. No se resolvieron conflictos cambiando reglas académicas: los conflictos A3/A4 fueron de agregación de módulos y sustitución explícita de la implementación A4 por la versión posterior.

Archivos compartidos modificados: `src/modules/academico/academico.module.ts`, `prisma/schema.prisma`, `src/modules/academico/calificaciones/*`, `src/modules/academico/configuracion-evaluacion/*`, `src/modules/academico/consolidacion-notas/*` y `src/modules/academico/finalizacion-asignacion-periodo/*`. La única migración nueva es `prisma/migrations/20261031190000_pv01_consolidacion_notas/migration.sql`.

## Verificación

| Comando | Resultado |
|---|---|
| `npx.cmd prisma validate` | OK |
| `npx.cmd prisma generate` | OK |
| `npm.cmd run build` | OK |
| `npm.cmd test` | 91 archivos, 957 tests OK |
| `git diff --check` | OK |

Estos resultados son unitarios/estáticos. No prueban el flujo completo ni autorizan aplicar la migración en RDS compartida.

## Casos de prueba para una base aislada

1. Configurar año cuantitativo y cualitativo, equivalencias completas/incompletas y comprobar bloqueo después de nota, acta o promoción.
2. Crear cuatro períodos, un entregable padre con hojas en cada bimestre y competencias heredadas; comprobar `NO_EVALUABLE` e `INCOMPLETA`.
3. Registrar evidencias cuantitativas y cualitativas, guardar consolidación y leer estados oficiales `PENDIENTE`, `CALIFICADO`, `EXONERADO_SIN_NOTA` y `NO_VERIFICABLE`.
4. Probar exoneraciones autorizadas con alcance `AREA`, `COMPETENCIA` y `ENTREGABLE`, vigentes/no vigentes y con fecha de evaluación.
5. Finalizar con cada bloqueo, verificar el detalle, finalizar correctamente y comprobar que entregables/calificaciones posteriores son rechazados.
6. Ejecutar dos finalizaciones y una escritura de calificación concurrentes para comprobar el bloqueo transaccional.

## Informe final

| Responsable | Rama origen | Integrada en rama temporal | Tests | Estado funcional | Correcciones |
|---|---|---|---|---|---|
| A1 | `feature/regimen-evaluacion-ac-h22-h23` | No | Unitarios existentes OK; faltan vigencia/retroactividad | Parcial; no segura para fusionar | Rebase, migración compatible, contrato `idStep` con frontend. |
| A2 | ramas de entregables / `feature/ac-h09-h10-asociacion-competencias` | Ya estaba en develop | Entregables y transacciones OK | Parcial para E2E | Publicar contrato de cobertura y fecha verificable; pruebas aisladas. |
| A3 | `feat/pv01-consolidacion-notas` | Sí: `f0c6528`, `0eeabf1` | 957/957 globales | Implementado, integración contractual incompleta | Exponer contrato oficial consumible por A4. |
| A4 | `feat/a4-validacion-finalizacion-curso` | Sí: `a736367` | 957/957 globales | Parcial; duplicación y bug de alcances PV-05 | Reusar A3, corregir exoneraciones `COMPETENCIA/ENTREGABLE`, agregar E2E. |

## Decisión

La rama temporal **no está lista para un PR**. El build y los tests unitarios están verdes, pero son bloqueantes la falta del contrato A3→A4 y el manejo incompleto de exoneraciones por alcance. Antes de fusionar a `develop`, también debe resolverse A1 con una migración compatible. Frontend debe revisar únicamente el contrato de configuración (`idStep` 3/4, campos de régimen/vigencia), los estados/DTO de consolidación y el nuevo endpoint de validación/finalización; no se modificó el repositorio frontend.
