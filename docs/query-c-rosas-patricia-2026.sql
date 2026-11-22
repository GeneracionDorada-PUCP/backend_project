-- Asigna nivel C a las competencias anuales que actualmente no tienen
-- ningún resultado válido para Rosas Patricia (2026, sección 4A).
-- Usa B1 y B2 porque la consolidación anual exige al menos dos periodos válidos.
-- Ejecutar con PostgreSQL/Prisma después de verificar el SELECT de revisión.

BEGIN;

CREATE TEMP TABLE objetivos_nota_c ON COMMIT DROP AS
WITH matricula_objetivo AS (
  SELECT m.id AS matricula_id, m.seccion_grado_anio_id
  FROM matricula m
  JOIN estudiante e ON e.id = m.estudiante_id
  JOIN persona p ON p.id = e.persona_id
  JOIN anio_escolar ae ON ae.id = m.anio_escolar_id
  WHERE ae.anio = 2026
    AND m.estado = 'CONFIRMADA'
    AND p.apellido_paterno ILIKE 'Rosas%'
    AND p.nombres ILIKE '%Patricia%'
), competencias_seccion AS (
  SELECT DISTINCT
    mo.matricula_id,
    cgc.competencia_id
  FROM matricula_objetivo mo
  JOIN horario h ON h.seccion_grado_anio_id = mo.seccion_grado_anio_id
  JOIN asignacion_curso ac ON ac.horario_id = h.id
  JOIN docente_componente dc
    ON dc.docente_id = ac.docente_id
   AND dc.componente_curricular_id = ac.componente_curricular_id
  JOIN componente_grado cg ON cg.componente_curricular_id = dc.componente_curricular_id
  JOIN componente_grado_competencia cgc
    ON cgc.componente_curricular_id = cg.componente_curricular_id
   AND cgc.grado_id = cg.grado_id
  JOIN competencia c ON c.id = cgc.competencia_id
  WHERE c.fecha_eliminacion IS NULL
), faltantes AS (
  SELECT cs.matricula_id, cs.competencia_id
  FROM competencias_seccion cs
  LEFT JOIN nota_competencia_periodo ncp
    ON ncp.matricula_id = cs.matricula_id
   AND ncp.competencia_id = cs.competencia_id
   AND ncp.estado = 'CALIFICADO'
   AND ncp.nivel_logro_id IS NOT NULL
  GROUP BY cs.matricula_id, cs.competencia_id
  HAVING COUNT(ncp.id) = 0
), periodos_objetivo AS (
  SELECT pa.id AS periodo_academico_id
  FROM periodo_academico pa
  JOIN anio_escolar ae ON ae.id = pa.anio_escolar_id
  WHERE ae.anio = 2026
    AND pa.orden IN (1, 2)
)
SELECT f.matricula_id, f.competencia_id, po.periodo_academico_id
FROM faltantes f
CROSS JOIN periodos_objetivo po;

-- Revisión: deberían aparecer 18 filas (9 competencias x 2 bimestres).
SELECT
  o.matricula_id,
  p.apellido_paterno || ' ' || COALESCE(p.apellido_materno, '') || ', ' || p.nombres AS estudiante,
  c.nombre AS competencia,
  pa.orden AS bimestre
FROM objetivos_nota_c o
JOIN matricula m ON m.id = o.matricula_id
JOIN estudiante e ON e.id = m.estudiante_id
JOIN persona p ON p.id = e.persona_id
JOIN competencia c ON c.id = o.competencia_id
JOIN periodo_academico pa ON pa.id = o.periodo_academico_id
ORDER BY c.nombre, pa.orden;

INSERT INTO nota_competencia_periodo (
  competencia_id,
  periodo_academico_id,
  nivel_logro_id,
  matricula_id,
  promedio_ordinal,
  valor_numerico,
  estado,
  fecha_registro,
  fecha_modificacion
)
SELECT
  o.competencia_id,
  o.periodo_academico_id,
  nl.id,
  o.matricula_id,
  NULL,
  NULL,
  'CALIFICADO',
  NOW(),
  NOW()
FROM objetivos_nota_c o
CROSS JOIN nivel_logro nl
WHERE nl.nombre = 'C'
ON CONFLICT (matricula_id, competencia_id, periodo_academico_id)
DO UPDATE SET
  nivel_logro_id = EXCLUDED.nivel_logro_id,
  promedio_ordinal = NULL,
  valor_numerico = NULL,
  estado = 'CALIFICADO',
  fecha_modificacion = NOW();

COMMIT;
