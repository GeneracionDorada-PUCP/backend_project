# PV-04: competencias exigibles

## Contrato de consulta

`GET /api/asignaciones-curso/:asignacionCursoId/competencias-exigibles`

Requiere autenticación y uno de los roles `Director`, `Administrador` o `Docente`.

La respuesta contiene el año y grado derivados de la asignación, el componente, el área, `esEvaluable`, el estado de configuración y las competencias exigibles.

Los estados son:

- `CONFIGURADA`: existe al menos una asociación válida.
- `NO_EVALUABLE`: el componente no tiene área curricular.
- `INCOMPLETA`: el componente evaluable no está ofertado para el grado, no tiene competencias asociadas o tiene asociaciones inválidas.

Una configuración incompleta no se convierte automáticamente en no evaluable.

## Configuración

`POST /api/asignaciones-curso/competencias-exigibles`

Solo `Director` y `Administrador`.

```json
{
  "componenteCurricularId": "uuid",
  "gradoId": "uuid",
  "competenciaId": "uuid",
  "cicloAplicable": "VI"
}
```

La API valida que exista la oferta componente-grado, que la competencia pertenezca al mismo área y que el ciclo aplicable coincida con el ciclo de la competencia. La clave compuesta impide duplicados.

## Decisión sobre ciclos

El modelo existente no tenía ciclo en `grado` ni en `componente_grado`. Por eso esta primera migración guarda `ciclo_aplicable` en la asociación y exige que coincida con `competencia.ciclo`. La carga curricular debe definir el ciclo aplicable al configurar cada asociación. Si posteriormente se requiere validar el ciclo desde un catálogo oficial de grados, se deberá agregar esa fuente de verdad en una migración separada.

No se cargan asociaciones para los registros existentes y no se generan competencias, notas ni valores por defecto.

## Consumidores

El endpoint anterior de entregables conserva su forma de respuesta, pero ahora devuelve solo las competencias válidas del nuevo contrato cuando el servicio compartido está disponible. A2, A3 y A4 deben consultar el contrato compartido y respetar `INCOMPLETA` como bloqueo de configuración, no como ausencia de competencias.
