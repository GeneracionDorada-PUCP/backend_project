# A5 · Libreta de notas (AC-H07) y cierre general del bimestre

Módulos `academico/libreta-notas` y `academico/cierre-general`, con las capas del diagrama de
paquetes (`api → aplicacion → dominio`). No crean tablas ni migraciones.

## Cierre general (solo Director)

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/cierre-general/periodos/:periodoId` | Vista previa: cursos, estado y qué impide cerrar. |
| POST | `/cierre-general/periodos/:periodoId/cerrar` | Cierra ese bimestre si cumple las reglas. |

- Curso `CONFIGURADA`: debe estar `FINALIZADO` (PV-02).
- Curso `INCOMPLETA`: impide el cierre e indica qué falta.
- Curso `NO_EVALUABLE`: no se exige.
- Sin cursos asignados no se cierra. Solo se cierra un periodo `ABIERTO`; repetir sobre uno
  `CERRADO` no cambia la fecha. No toca otros bimestres ni cierra por fecha.
- Se vuelve a verificar con el periodo bloqueado (`FOR UPDATE`), el mismo bloqueo que toman la
  finalización docente y las escrituras de notas. Si está bloqueado responde 409 con
  `codigo: CIERRE_GENERAL_BLOQUEADO` y `detalle` con los faltantes.

## Libreta de notas

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/libreta-notas/anios` | Años con libretas accesibles. |
| GET | `/libreta-notas/estudiantes?anioEscolarId=&asignacionCursoId=` | Estudiantes accesibles. |
| GET | `/libreta-notas/matriculas/:matriculaId` | Libreta completa. |

**Permisos.** Director y Administrador ven todo. Apoderado: sus representados. Tutor: su sección.
Docente: las secciones donde enseña, con detalle de entregables solo de sus cursos. Lo demás
responde 404 sin revelar datos.

**Resultado por curso (criterios 4 a 6).** Se pondera con los pesos de las hojas de cada bimestre:
- Si falta una nota exigida, el curso no muestra resultado: `PENDIENTE` en el bimestre en curso y
  celda vacía en los demás.
- Una exoneración válida (PV-05) sale del cálculo; nunca se convierte en cero.
- `NO_VERIFICABLE` no es válida y deja el resultado incompleto.
- Los borradores no cuentan.

**Calificación final.** Es el promedio de los bimestres y aparece solo con todos calificados
(criterio 5). Es **referencial**: el contrato institucional no define una regla para la nota anual,
así que `resultadoAnualOficial` es siempre `null` y no se genera dictamen ni promoción.

**Competencias.** Solo lee los resultados oficiales guardados por A3
(`ConsolidacionNotasService.listarOficialesDeMatricula`); no recalcula promedios.

## Avance de notas por curso (A3/A4)

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/calificaciones/docente/resumen-cursos?anioEscolarId=&periodoAcademicoId=` | Tarjetas de cursos. |
| GET | `/calificaciones/docente/cursos/:asignacionId/periodos/:periodoId/hojas` | Hojas con unidad, competencia y avance. |

Es de solo lectura y usa la cobertura de PV-05. "Listo para cerrar" no se decide aquí: lo confirma
la validación de A4 (`validacion-finalizacion`).
