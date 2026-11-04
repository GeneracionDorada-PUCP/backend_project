# A3 — Contrato para frontend de registro y consolidación de notas

Especificación basada en la rama `integration/frontend-backend-diagnostico`.

Esta revisión no modifica código, Prisma, migraciones, datos, ramas ni historial. Los ejemplos de UUID son simulados y no representan registros de la base de datos.

## 1. Alcance y actores

A3 tiene dos responsabilidades diferenciadas:

1. Registrar o modificar evidencias/notas por entregable hoja.
2. Calcular, consultar y persistir resultados oficiales por estudiante y competencia.

La fuente oficial de resultados por competencia es `ConsolidacionNotasService`. A4 consume ese servicio mediante un puerto interno; el frontend debe consumir sus endpoints HTTP y no recalcular promedios ni exoneraciones.

Referencias principales:

- [Controlador de calificaciones](../src/modules/academico/calificaciones/api/calificaciones.controller.ts)
- [Servicio de calificaciones](../src/modules/academico/calificaciones/aplicacion/calificaciones.service.ts)
- [DTO para guardar calificaciones](../src/modules/academico/calificaciones/api/dto/guardar-calificaciones.dto.ts)
- [Controlador de consolidación](../src/modules/academico/consolidacion-notas/api/consolidacion-notas.controller.ts)
- [Servicio de consolidación](../src/modules/academico/consolidacion-notas/aplicacion/consolidacion-notas.service.ts)
- [Reglas de consolidación](../src/modules/academico/consolidacion-notas/dominio/consolidacion-notas.ts)

Todos los endpoints siguientes están bajo el prefijo global `/api` de la aplicación.

## 2. Endpoints reales de A3

### 2.1 Registro de notas por entregable

#### `GET /calificaciones/docente/entregables`

Acción: consulta del avance de entregables hoja asignados al docente autenticado.

Permiso:

- JWT válido.
- Rol `DOCENTE`.

Entrada:

- Sin parámetros.
- La identidad se obtiene de `CurrentUser`.

Respuesta: arreglo de `CalificacionEntregableResumen`.

```json
[
  {
    "id": "11111111-1111-4111-8111-111111111111",
    "titulo": "Actividad de clasificación",
    "descripcion": "Actividad del bimestre",
    "fechaLimite": "2026-04-30T00:00:00.000Z",
    "peso": 30,
    "asignacionCursoId": "22222222-2222-4222-8222-222222222222",
    "componente": "Matemática",
    "seccionId": "33333333-3333-4333-8333-333333333333",
    "seccion": "3ro de Secundaria A",
    "anioEscolarId": "44444444-4444-4444-8444-444444444444",
    "anio": 2026,
    "total": 28,
    "registrados": 24
  }
]
```

Campos relevantes para UI:

- `id`: entregable hoja.
- `asignacionCursoId`: curso/sección asignado al docente.
- `seccion`, `anio`, `componente`: contexto visible.
- `total`, `registrados`: avance de registro.

Errores posibles:

- `401`: falta de autenticación o token inválido.
- `403`: la cuenta no tiene perfil docente activo.

#### `GET /calificaciones/entregable/:id`

Acción: consulta del detalle de un entregable hoja y de sus estudiantes.

Parámetros de ruta:

- `id`: UUID v4 del entregable.

Permiso:

- JWT válido.
- Rol `DOCENTE`.
- El servicio valida que el docente autenticado sea titular de la asignación.

Respuesta: `DetalleCalificacionesRespuesta`.

```json
{
  "asignacionCursoId": "22222222-2222-4222-8222-222222222222",
  "periodoAcademicoId": "55555555-5555-4555-8555-555555555555",
  "entregable": {
    "id": "11111111-1111-4111-8111-111111111111",
    "titulo": "Actividad de clasificación",
    "fechaLimite": "2026-04-30T00:00:00.000Z",
    "peso": 30,
    "competencia": "Resuelve problemas de cantidad"
  },
  "curso": "Matemática",
  "seccion": "3ro de Secundaria A",
  "anio": 2026,
  "configuracion": {
    "tipoRegistro": "CUANTITATIVO",
    "minimo": 0,
    "maximo": 20,
    "niveles": []
  },
  "estudiantes": [
    {
      "matriculaId": "66666666-6666-4666-8666-666666666666",
      "codigo": "EST-001",
      "nombre": "APELLIDO, NOMBRE",
      "nota": 16.5,
      "nivel": null,
      "estado": "CALIFICADA"
    },
    {
      "matriculaId": "77777777-7777-4777-8777-777777777777",
      "codigo": "EST-002",
      "nombre": "APELLIDO, NOMBRE 2",
      "nota": null,
      "nivel": null,
      "estado": "PENDIENTE"
    }
  ]
}
```

Errores relevantes:

- `400`: periodo no abierto, entregable no habilitado, nota inválida o DTO inválido.
- `401` / `403`: sesión inválida o el docente no es titular.
- `404`: entregable, asignación, período o contexto no encontrado.
- `409`: la asignación/período ya está finalizada o existe una operación concurrente.

#### `PUT /calificaciones/entregable/:id`

Acción: registro, edición o eliminación lógica de resultados de estudiantes para un entregable hoja.

Parámetro:

- `id`: UUID v4 del entregable.

DTO de entrada `GuardarCalificacionesDto`:

```json
{
  "resultados": [
    {
      "matriculaId": "66666666-6666-4666-8666-666666666666",
      "nota": 16.5
    },
    {
      "matriculaId": "88888888-8888-4888-8888-888888888888",
      "nivel": "AD"
    }
  ],
  "eliminar": [
    "99999999-9999-4999-8999-999999999999"
  ]
}
```

Reglas del DTO:

- `matriculaId` es UUID v4.
- `nota` es opcional, numérica, de `0` a `20`, máximo dos decimales.
- `nivel` es opcional y textual.
- `eliminar` es un arreglo opcional de UUID v4.
- Una nota vacía se interpreta como ausencia de nota, no como cero.

Respuesta `GuardarCalificacionesRespuesta`:

```json
{
  "mensaje": "Calificaciones guardadas correctamente",
  "guardados": 2
}
```

La edición está permitida solamente si el período está `ABIERTO`, el entregable está `HABILITADO` y la asignación no está `FINALIZADA`.

### 2.2 Consolidación oficial por competencia

DTO común de consulta `ConsolidacionNotasQueryDto`:

```json
{
  "asignacionCursoId": "22222222-2222-4222-8222-222222222222",
  "periodoAcademicoId": "55555555-5555-4555-8555-555555555555"
}
```

Ambos campos son obligatorios y deben ser UUID v4. Se envían como query string.

#### `GET /consolidaciones-notas/preview`

Acción: consulta calculada de resultados actuales. Si la asignación ya está finalizada, devuelve los resultados persistidos.

Permiso:

- JWT válido.
- Rol `DOCENTE`.
- El servicio verifica que el docente autenticado sea titular de la asignación.

#### `GET /consolidaciones-notas`

Acción: consulta de resultados oficiales persistidos. Para una asignación en proceso, el servicio devuelve el estado persistido disponible, marcando como `PENDIENTE` lo que todavía no tiene registro oficial.

#### `POST /consolidaciones-notas/guardar`

Acción: consolidación y persistencia oficial. No recibe body; los parámetros son query string mediante `ConsolidacionNotasQueryDto`.

La operación exige período `ABIERTO`, contexto válido, cobertura y resultados completos. Persiste en `nota_competencia_periodo` mediante `upsert`.

### 2.3 Respuesta común de consolidación

`ConsolidacionNotasRespuesta`:

```json
{
  "asignacionCursoId": "22222222-2222-4222-8222-222222222222",
  "periodoAcademicoId": "55555555-5555-4555-8555-555555555555",
  "anioEscolarId": "44444444-4444-4444-8444-444444444444",
  "anio": 2026,
  "tipoRegistro": "CUANTITATIVO",
  "periodoEstado": "ABIERTO",
  "resultados": [],
  "notasPersistidas": 0,
  "completo": false,
  "observaciones": [],
  "origen": "CALCULADO"
}
```

Cada elemento de `resultados` tiene esta forma:

```json
{
  "matriculaId": "66666666-6666-4666-8666-666666666666",
  "estudiante": "APELLIDO, NOMBRE",
  "competenciaId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  "competencia": "Resuelve problemas de cantidad",
  "estado": "CALIFICADO",
  "entregablesAplicables": 2,
  "evidenciasCalificadas": 2,
  "evidenciasPendientes": 0,
  "exoneraciones": 0,
  "promedioExacto": "16.500000000000000000",
  "promedioMostrado": "16.50",
  "nivelLogro": {
    "id": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    "nombre": "A",
    "valorOrdinal": 2
  },
  "completo": true,
  "faltantes": [],
  "hojasPendientes": [],
  "hojasNoVerificables": []
}
```

Errores del contrato:

- `400`: UUID inválido, periodo de otro año, contexto académico inconsistente o configuración inválida.
- `401`: no autenticado.
- `403`: cuenta no vinculada a docente activo o docente no titular de la asignación.
- `404`: asignación, periodo, año o configuración no encontrados.
- `409`: intento de guardar con período cerrado, asignación finalizada o concurrencia incompatible.

## 3. Datos necesarios para las pantallas

| Dato de UI | Fuente real | Endpoint/método | Observación |
|---|---|---|---|
| Año escolar | Asignación del docente | `GET /docentes/me/asignaciones` o `GET /docentes/:id/asignaciones` | La pantalla actual usa `anioEscolar.id`, `anioEscolar.anio` y `estado`. |
| Bimestre/período | Períodos del año | `GET /periodo-academico?anioEscolarId=UUID` | Devuelve `id`, `orden`, `estado`, fechas. |
| Curso | Asignación docente | `GET /docentes/me/asignaciones` | Incluye componente curricular, grado, sección y año. |
| Sección | Asignación docente | `GET /docentes/me/asignaciones` | La sección viene anidada en la asignación. |
| Estudiante | Detalle del entregable | `GET /calificaciones/entregable/:id` | Devuelve matrícula, código, nombre, nota/nivel y estado de evidencia. |
| Entregables | Entregables de asignación/período | `GET /entregable?asignacionCursoId=&periodoAcademicoId=` | La respuesta de lectura contiene título, estado, peso, padre y periodo. |
| Hojas evaluables A2 | Cobertura | `GET /entregable/cobertura` | Devuelve hojas terminales vigentes, competencia resuelta y fecha verificable. |
| Competencia efectiva/heredada | A2 cobertura y consolidación A3 | `GET /entregable/cobertura` / `GET /consolidaciones-notas*` | La herencia se resuelve en backend; el frontend no debe inferirla. |
| Nota por hoja | Detalle y registro A3 | `GET /calificaciones/entregable/:id`, `PUT /calificaciones/entregable/:id` | Nota cuantitativa o nivel cualitativo. |
| Promedio por competencia | Consolidación A3 | `GET /consolidaciones-notas*` | Usar `promedioMostrado`, `promedioExacto` y `nivelLogro`. |
| Nivel de logro | Consolidación A3 | `GET /consolidaciones-notas*` | `nivelLogro` puede ser `null` en pendientes/exoneraciones sin nota. |
| Estado | Consolidación A3 | `GET /consolidaciones-notas*` | Estados oficiales: `CALIFICADO`, `PENDIENTE`, `EXONERADO_SIN_NOTA`, `NO_VERIFICABLE`. |
| Exoneraciones | Consolidación A3 | `GET /consolidaciones-notas*` | Se reflejan en `exoneraciones` y en el estado resultante. No se exponen como un catálogo separado en este contrato. |

## 4. Reglas existentes

### 4.1 Registro de notas

Implementado:

- El registro se hace por entregable hoja.
- El backend valida que el docente sea titular.
- Solo se edita un período `ABIERTO`.
- El entregable debe estar `HABILITADO`.
- Una asignación `FINALIZADA` no admite modificaciones.
- Nota cuantitativa: `0` a `20`, máximo dos decimales.
- Campo vacío significa ausencia de nota, no cero.
- Nivel cualitativo se almacena como nivel, no como nota numérica.

Referencia: `CalificacionesService.guardar` y `normalizarNotaCuantitativa`.

### 4.2 Consolidación cuantitativa

Implementado en [consolidacion-notas.ts](../src/modules/academico/consolidacion-notas/dominio/consolidacion-notas.ts):

- Promedia las notas válidas de las evidencias aplicables.
- Usa aritmética decimal de Prisma.
- `promedioMostrado` se presenta con dos decimales mediante `toFixed(2)`.
- La clasificación por equivalencia usa los mínimos configurados y no redondea el promedio antes de buscar el rango.
- Las equivalencias pertenecen a la configuración académica del año.

### 4.3 Consolidación cualitativa

Implementado:

- `C = 0`.
- `B = 1`.
- `A = 2`.
- `AD = 3`.
- Se promedia el ordinal.
- Los empates exactos en `.5` se resuelven hacia abajo.
- El resultado se traduce al nivel institucional correspondiente.

### 4.4 Pendientes

Implementado:

- Si no existe evidencia calificable para una hoja exigida, la competencia puede quedar `PENDIENTE`.
- Una nota vacía no se transforma en cero.
- Una competencia sin hojas evaluables produce `faltantes: ["SIN_HOJAS_EVALUABLES"]` y estado pendiente.
- La UI debe mostrar `promedio...: null`, `nivelLogro: null` y el detalle de hojas pendientes.

### 4.5 Cobertura PV-04 / A2

Implementado en [CoberturaEntregablesService](../src/modules/academico/entregables/aplicacion/cobertura-entregables.service.ts):

- Consulta las competencias exigibles mediante `CompetenciasExigiblesService`.
- Considera hojas terminales sin hijos vigentes.
- Resuelve la competencia propia o heredada del padre más cercano.
- Devuelve `competenciasCubiertas` y `competenciasFaltantes`.
- Distingue `CONFIGURADA`, `NO_EVALUABLE` e `INCOMPLETA`.
- Resuelve la fecha de evaluación propia o heredada del padre.

El endpoint HTTP de lectura es `GET /entregable/cobertura` con `asignacionCursoId` y `periodoAcademicoId`.

La consolidación A3 vuelve a consultar las competencias exigibles y resuelve la herencia para calcular resultados. Esto no debe interpretarse como un segundo contrato de cobertura para el frontend: A2 sigue siendo el productor del reporte de cobertura y A3 lo utiliza dentro de su cálculo.

### 4.6 Exoneraciones PV-05

Implementado:

- A3 consulta `ExoneracionesService.verificarCoberturasPorLote`.
- Considera exoneraciones autorizadas por área, competencia o entregable, según alcance y fechas.
- Una exoneración aplicable puede producir `EXONERADO_SIN_NOTA`.
- Una exoneración que no se puede verificar produce `NO_VERIFICABLE` y no se considera una exoneración válida.
- No se inventan notas para exoneraciones sin nota.

### 4.7 Persistencia oficial

Implementado:

- `POST /consolidaciones-notas/guardar` persiste resultados en `nota_competencia_periodo`.
- La persistencia usa `upsert` por matrícula, competencia y período.
- `GET /consolidaciones-notas` devuelve datos persistidos y marca como pendientes las combinaciones sin fila oficial.
- Al finalizar, A4 registra como oficiales exactamente los resultados validados por A3 dentro de la misma transacción.

### 4.8 Supuestos que no deben convertirse en reglas UI

No se debe asumir desde el frontend:

- Qué hojas pertenecen a una competencia por el texto del título.
- Qué exoneración aplica por fechas o alcance.
- Qué período está abierto sin consultar `periodoEstado`.
- Que la ausencia de nota equivale a `0`.
- Que una lista vacía significa necesariamente “sin estudiantes”; puede ser una respuesta sin resultados o un error que la UI debe reportar.
- Que todos los años tienen cuatro períodos: el modelo admite modalidad de períodos; la UI debe usar la lista real de `GET /periodo-academico`.

## 5. Dependencias A2, A3 y A4

### A2 → A3

Productor:

- `CoberturaEntregablesService.consultarCobertura(...)`.
- Endpoint `GET /entregable/cobertura` para consulta de UI.

Consumidor:

- `ConsolidacionNotasService.calcular(...)` consulta competencias exigibles, resuelve hojas y herencia y cruza las evidencias por competencia.

Datos compartidos:

- `asignacionCursoId`.
- `periodoAcademicoId`.
- Competencias exigibles.
- Hojas evaluables.
- Competencia efectiva.
- Fecha verificable.
- Competencias faltantes.

El frontend debe consumir los contratos ya construidos y no duplicar la resolución de herencia ni de cobertura.

### A3 → A4

Productor:

- `ConsolidacionNotasService.consultarResultadosOficiales(...)`.
- Persistencia `nota_competencia_periodo`.

Consumidor:

- [Proveedor de resultados A3](../src/modules/academico/finalizacion-asignacion-periodo/infraestructura/proveedor-resultados-competencia.a3.ts).
- `FinalizacionAsignacionPeriodoService.validar(...)`.

A4 recibe resultados por estudiante y competencia, incluyendo pendientes, exoneraciones sin nota y resultados no verificables. No debe crear un cálculo alternativo.

## 6. Mapa frontend actual

### Rutas

La ruta actual del docente es:

- `docente/entregables` → [CalificacionesView.vue](../../frontend_project/src/modules/academico/views/CalificacionesView.vue).

La ruta de cursos y entregables es:

- `docente/registro-entregables` → [CursosAsignadosView.vue](../../frontend_project/src/modules/academico/views/CursosAsignadosView.vue).
- `docente/registro-entregables/:asignacionCursoId` → [RegistroEntregablesView.vue](../../frontend_project/src/modules/academico/views/RegistroEntregablesView.vue).

Rutas declaradas en [rutas.ts](../../frontend_project/src/modules/academico/rutas.ts).

No existe todavía una vista de libreta integrada en la rama base; el placeholder está en [rutas-placeholder.ts](../../frontend_project/src/modules/auth/rutas-placeholder.ts).

### Vistas y componentes reutilizables

- [CalificacionesView.vue](../../frontend_project/src/modules/academico/views/CalificacionesView.vue): selección de curso, período, entregables, detalle de estudiantes y registro de notas.
- [RegistroEntregablesView.vue](../../frontend_project/src/modules/academico/views/RegistroEntregablesView.vue): configuración de entregables y cuatro selectores de bimestre cuando el año los proporciona.
- [FinalizacionCursoPanel.vue](../../frontend_project/src/modules/academico/components/FinalizacionCursoPanel.vue): consulta y ejecución de finalización A4.
- [EntregableArbol.vue](../../frontend_project/src/modules/academico/components/entregables/EntregableArbol.vue): representación jerárquica de entregables.
- [EntregableDetalle.vue](../../frontend_project/src/modules/academico/components/entregables/EntregableDetalle.vue): detalle y edición de entregables.

### Servicios HTTP

- [calificacionesService.ts](../../frontend_project/src/modules/academico/services/calificacionesService.ts): docentes, asignaciones, entregables, detalle y guardado de notas.
- [entregablesApiService.ts](../../frontend_project/src/modules/academico/services/entregablesApiService.ts): asignaciones, períodos, entregables, competencias, cobertura indirecta y ponderaciones.
- [periodoAcademicoService.ts](../../frontend_project/src/modules/academico/services/periodoAcademicoService.ts): resolución del período actual y permiso de edición.
- [finalizacionCursoService.ts](../../frontend_project/src/modules/academico/services/finalizacionCursoService.ts): estado, validación y finalización A4.

### Datos que aún no se muestran completamente

La pantalla actual de [CalificacionesView.vue](../../frontend_project/src/modules/academico/views/CalificacionesView.vue) muestra registro por entregable, pero no presenta una tabla completa de resultados consolidados por competencia. Falta mostrar directamente:

- Promedio por competencia.
- Nivel de logro consolidado.
- Estado `NO_VERIFICABLE`.
- Competencias faltantes de cobertura.
- Detalle de hojas pendientes por competencia.
- Origen `CALCULADO` o `PERSISTIDO`.
- Número de resultados persistidos.

Puede reutilizarse la selección de curso/período y el contexto de `CalificacionesView`, agregando una pestaña de resultados que consuma `GET /consolidaciones-notas/preview` y `GET /consolidaciones-notas`. El botón de persistencia debe usar `POST /consolidaciones-notas/guardar` y respetar `completo` y `periodoEstado`.

## 7. Ejemplos de escenarios

### 7.1 Curso con dos competencias y tres hojas

Respuesta fiel al contrato de cobertura:

```json
{
  "asignacionCursoId": "22222222-2222-4222-8222-222222222222",
  "periodoAcademicoId": "55555555-5555-4555-8555-555555555555",
  "esEvaluable": true,
  "estadoConfiguracion": "CONFIGURADA",
  "todasLasCompetenciasCubiertas": true,
  "competenciasExigibles": [
    { "id": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "nombre": "Resuelve problemas de cantidad" },
    { "id": "cccccccc-cccc-4ccc-8ccc-cccccccccccc", "nombre": "Indaga mediante métodos científicos" }
  ],
  "competenciasCubiertas": [
    { "id": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "nombre": "Resuelve problemas de cantidad" },
    { "id": "cccccccc-cccc-4ccc-8ccc-cccccccccccc", "nombre": "Indaga mediante métodos científicos" }
  ],
  "competenciasFaltantes": [],
  "hojas": [
    {
      "id": "11111111-1111-4111-8111-111111111111",
      "titulo": "Actividad de clasificación",
      "estado": "HABILITADO",
      "competenciaId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      "competencia": "Resuelve problemas de cantidad",
      "entregablePadreId": null,
      "pesoComponente": 30,
      "fechaEvaluacion": "2026-04-30T00:00:00.000Z",
      "tieneFechaVerificable": true
    },
    {
      "id": "22222222-2222-4222-8222-222222222223",
      "titulo": "Resolución de problemas",
      "estado": "HABILITADO",
      "competenciaId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      "competencia": "Resuelve problemas de cantidad",
      "entregablePadreId": "99999999-9999-4999-8999-999999999999",
      "pesoComponente": 70,
      "fechaEvaluacion": "2026-05-02T00:00:00.000Z",
      "tieneFechaVerificable": true
    },
    {
      "id": "33333333-3333-4333-8333-333333333334",
      "titulo": "Informe experimental",
      "estado": "HABILITADO",
      "competenciaId": "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      "competencia": "Indaga mediante métodos científicos",
      "entregablePadreId": null,
      "pesoComponente": 100,
      "fechaEvaluacion": "2026-05-05T00:00:00.000Z",
      "tieneFechaVerificable": true
    }
  ],
  "totalExigibles": 2,
  "totalCubiertas": 2,
  "totalFaltantes": 0,
  "totalHojas": 3,
  "observaciones": []
}
```

### 7.2 Notas completas y promedio calculado

```json
{
  "asignacionCursoId": "22222222-2222-4222-8222-222222222222",
  "periodoAcademicoId": "55555555-5555-4555-8555-555555555555",
  "anioEscolarId": "44444444-4444-4444-8444-444444444444",
  "anio": 2026,
  "tipoRegistro": "CUANTITATIVO",
  "periodoEstado": "ABIERTO",
  "resultados": [
    {
      "matriculaId": "66666666-6666-4666-8666-666666666666",
      "estudiante": "APELLIDO, NOMBRE",
      "competenciaId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      "competencia": "Resuelve problemas de cantidad",
      "estado": "CALIFICADO",
      "entregablesAplicables": 2,
      "evidenciasCalificadas": 2,
      "evidenciasPendientes": 0,
      "exoneraciones": 0,
      "promedioExacto": "16.500000000000000000",
      "promedioMostrado": "16.50",
      "nivelLogro": { "id": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "nombre": "A", "valorOrdinal": 2 },
      "completo": true,
      "faltantes": [],
      "hojasPendientes": [],
      "hojasNoVerificables": []
    }
  ],
  "notasPersistidas": 1,
  "completo": true,
  "observaciones": [],
  "origen": "CALCULADO"
}
```

### 7.3 Notas pendientes

```json
{
  "estado": "PENDIENTE",
  "promedioExacto": null,
  "promedioMostrado": null,
  "nivelLogro": null,
  "completo": false,
  "faltantes": [],
  "hojasPendientes": [
    {
      "id": "33333333-3333-4333-8333-333333333334",
      "titulo": "Informe experimental",
      "estado": "HABILITADO"
    }
  ],
  "hojasNoVerificables": []
}
```

### 7.4 Competencia exigible sin cobertura

```json
{
  "estadoConfiguracion": "CONFIGURADA",
  "todasLasCompetenciasCubiertas": false,
  "competenciasExigibles": [
    { "id": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "nombre": "Resuelve problemas de cantidad" },
    { "id": "cccccccc-cccc-4ccc-8ccc-cccccccccccc", "nombre": "Indaga mediante métodos científicos" }
  ],
  "competenciasCubiertas": [
    { "id": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "nombre": "Resuelve problemas de cantidad" }
  ],
  "competenciasFaltantes": [
    { "id": "cccccccc-cccc-4ccc-8ccc-cccccccccccc", "nombre": "Indaga mediante métodos científicos" }
  ],
  "totalExigibles": 2,
  "totalCubiertas": 1,
  "totalFaltantes": 1,
  "totalHojas": 2,
  "observaciones": ["Hay competencias exigibles sin hojas evaluables"]
}
```

La consolidación para esa competencia queda `PENDIENTE` con `faltantes: ["SIN_HOJAS_EVALUABLES"]`.

### 7.5 Estudiante con exoneración válida

```json
{
  "matriculaId": "66666666-6666-4666-8666-666666666666",
  "estudiante": "APELLIDO, NOMBRE",
  "competenciaId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  "competencia": "Resuelve problemas de cantidad",
  "estado": "EXONERADO_SIN_NOTA",
  "entregablesAplicables": 0,
  "evidenciasCalificadas": 0,
  "evidenciasPendientes": 0,
  "exoneraciones": 2,
  "promedioExacto": null,
  "promedioMostrado": null,
  "nivelLogro": null,
  "completo": true,
  "faltantes": [],
  "hojasPendientes": [],
  "hojasNoVerificables": []
}
```

### 7.6 Período cerrado o asignación finalizada

Período cerrado: el resultado conserva el mismo esquema, pero `periodoEstado` es `CERRADO`; el backend rechaza guardar.

```json
{
  "periodoEstado": "CERRADO",
  "origen": "PERSISTIDO",
  "completo": true,
  "notasPersistidas": 2,
  "observaciones": []
}
```

Asignación finalizada: `GET /consolidaciones-notas/preview` devuelve resultados persistidos y `POST /consolidaciones-notas/guardar` no debe intentarse.

Para el estado de finalización, el frontend puede consultar:

```text
GET /asignaciones-curso/:asignacionCursoId/periodos/:periodoAcademicoId/estado
```

La respuesta contiene `estado`, `finalizadoPorId`, `fechaFinalizacion` y `periodoEstado`.

## 8. Matriz de viabilidad de UI

| Elemento a mostrar | Estado del backend | Fuente | Trabajo frontend |
|---|---|---|---|
| Año escolar | Disponible | Asignaciones del docente | Reutilizar selector de curso y mostrar `anioEscolar.anio`. |
| Bimestre | Disponible | `GET /periodo-academico` | Mostrar los períodos reales; no asumir cuatro si el año devuelve otra modalidad. |
| Curso y sección | Disponible | `GET /docentes/me/asignaciones` o endpoint de asignaciones por docente | Reutilizar tarjetas y contexto actual. |
| Estudiantes | Disponible | `GET /calificaciones/entregable/:id` | Reutilizar tabla de estudiantes. |
| Hojas evaluables | Disponible | `GET /entregable/cobertura` | Combinar con el contexto del entregable; no inferir hojas desde títulos. |
| Competencia efectiva | Disponible | Cobertura A2 y resultados A3 | No requiere endpoint nuevo. Mostrar la competencia devuelta. |
| Competencia heredada | Disponible en backend | `HojaEvaluableItem.competenciaId` y `competencia` | Reutilizar el valor resuelto; no recorrer padres en Vue. |
| Nota por hoja | Disponible | Detalle y `PUT /calificaciones/entregable/:id` | Reutilizar formulario de registro. |
| Promedio por competencia | Disponible | `GET /consolidaciones-notas/preview` o `GET /consolidaciones-notas` | Crear panel o pestaña de consolidación. |
| Nivel de logro | Disponible | `resultado.nivelLogro` | Mostrar nombre y opcionalmente ordinal. |
| Pendientes | Disponible | `estado`, `hojasPendientes`, `completo` | Mostrar detalle y bloquear guardado oficial si corresponde. |
| Exoneraciones válidas | Disponible | `estado`, `exoneraciones` | Mostrar “Exonerado sin nota”; no mostrar cero. |
| Exoneraciones no verificables | Disponible | `estado: NO_VERIFICABLE`, `hojasNoVerificables` | Mostrar motivo devuelto por backend. |
| Estado calculado/persistido | Disponible | `origen` | Etiquetar vista previa versus resultado oficial. |
| Persistir consolidación | Disponible | `POST /consolidaciones-notas/guardar` | Habilitar solo con `completo` y período abierto. |
| Estado FINALIZADO | Disponible | Endpoint de finalización A4 | Reutilizar `FinalizacionCursoPanel`. |
| Fórmula detallada por ponderaciones | Disponible por otro endpoint | `GET /entregable/asignacion/:id/periodo/:periodo/resumen` | Opcional para una vista de detalle; no confundirla con el promedio oficial por competencia. |
| Tabla histórica anual completa | Parcial | Se requiere consultar cada período | Combinar respuestas por período o solicitar endpoint anual nuevo. |
| Libreta anual consolidada | No disponible como contrato A3 | El placeholder de libreta no consume resultados oficiales | A5 debe consumir `consultarResultadosOficiales` o un endpoint anual que lo agregue. |
| Competencias exigibles como endpoint directo para docente | Parcial | Se obtienen dentro de cobertura/consolidación | No crear una consulta duplicada salvo que Stitch necesite una pantalla independiente. |

## 9. Recomendación de diseño Stitch/Vue

La pantalla puede organizarse en tres niveles:

1. **Contexto**: año escolar, período real, curso, grado y sección.
2. **Registro**: entregables hoja y tabla de estudiantes para capturar notas.
3. **Consolidación**: tabla por estudiante y competencia, con promedio/nivel, estado y detalle de faltantes o exoneraciones.

La pestaña “Libretas” puede reservarse visualmente, pero no debe consumir el cálculo antiguo de A5. Debe quedar deshabilitada o marcada como próxima hasta que su servicio consuma los resultados oficiales de A3.

## 10. Límites de esta especificación

- No se ejecutaron escrituras, migraciones, seeds ni consultas contra una base compartida.
- Los JSON son ejemplos simulados conforme a las interfaces reales; no son respuestas obtenidas de datos reales.
- El frontend actual puede registrar notas y usar finalización A4, pero todavía necesita una pantalla específica para mostrar completamente la respuesta de consolidación A3.
- No existe en el contrato actual un endpoint anual de libreta que agregue automáticamente los cuatro períodos. Para esa pantalla se debe combinar cada período real o definir posteriormente un contrato A5 basado en A3.
