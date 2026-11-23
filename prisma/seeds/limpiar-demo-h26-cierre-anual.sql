-- Elimina únicamente el fixture H26 creado por demo-h26-cierre-anual.sql.
-- El script solo se permite sobre colegio_db y elimina exclusivamente el año/matrícula demo.

BEGIN;

DO $$
DECLARE
  v_anio_id uuid;
BEGIN
  IF current_database() <> 'colegio_db' THEN
    RAISE EXCEPTION 'Limpieza cancelada: la base actual es %, debe ser colegio_db.', current_database();
  END IF;

  SELECT m.anio_escolar_id INTO v_anio_id
  FROM matricula m
  JOIN estudiante e ON e.id = m.estudiante_id
  JOIN anio_escolar ae ON ae.id = m.anio_escolar_id
  WHERE e.codigo_estudiante LIKE 'DEMO-H26-%'
    AND ae.anio = 2099
  LIMIT 1;

  IF v_anio_id IS NULL THEN
    RAISE NOTICE 'No se encontró el estudiante demo; no hay datos que limpiar.';
  ELSE
    DELETE FROM log_auditoria la
    USING nota_competencia_anual nca, matricula m, estudiante e
    WHERE la.entidad_id = nca.id
      AND nca.matricula_id = m.id
      AND m.estudiante_id = e.id
      AND e.codigo_estudiante LIKE 'DEMO-H26-%'
      AND m.anio_escolar_id = v_anio_id;

    DELETE FROM nota_competencia_anual nca
    USING matricula m, estudiante e
    WHERE nca.matricula_id = m.id
      AND m.estudiante_id = e.id
      AND e.codigo_estudiante LIKE 'DEMO-H26-%'
      AND m.anio_escolar_id = v_anio_id;

    DELETE FROM nota_competencia_periodo ncp
    USING matricula m, estudiante e
    WHERE ncp.matricula_id = m.id
      AND m.estudiante_id = e.id
      AND e.codigo_estudiante LIKE 'DEMO-H26-%'
      AND m.anio_escolar_id = v_anio_id;

    DELETE FROM estado_asignacion_periodo eap
    USING asignacion_curso ac, horario h, seccion_grado_anio sg, componente_curricular cc
    WHERE eap.asignacion_curso_id = ac.id
      AND sg.anio_escolar_id = v_anio_id
      AND cc.nombre LIKE 'Curso Demo H26 %';

    DELETE FROM asignacion_curso ac
    USING horario h, seccion_grado_anio sg, componente_curricular cc
    WHERE ac.horario_id = h.id
      AND sg.anio_escolar_id = v_anio_id
      AND cc.nombre LIKE 'Curso Demo H26 %';

    DELETE FROM horario h
    USING seccion_grado_anio sg, grado g
    WHERE h.seccion_grado_anio_id = sg.id
      AND sg.grado_id = g.id
      AND sg.anio_escolar_id = v_anio_id
      AND g.nombre LIKE 'Grado Demo H26 %';

    DELETE FROM docente_componente dc
    USING componente_curricular cc
    WHERE dc.componente_curricular_id = cc.id
      AND cc.nombre LIKE 'Curso Demo H26 %';

    DELETE FROM componente_grado_competencia cgc
    USING componente_curricular cc
    WHERE cgc.componente_curricular_id = cc.id
      AND cc.nombre LIKE 'Curso Demo H26 %';

    DELETE FROM componente_grado cg
    USING componente_curricular cc
    WHERE cg.componente_curricular_id = cc.id
      AND cc.nombre LIKE 'Curso Demo H26 %';

    DELETE FROM componente_curricular
    WHERE nombre LIKE 'Curso Demo H26 %';

    DELETE FROM competencia
    WHERE nombre LIKE 'Competencia de demostración H26 %';

    DELETE FROM matricula m
    USING estudiante e
    WHERE m.estudiante_id = e.id
      AND m.anio_escolar_id = v_anio_id
      AND e.codigo_estudiante LIKE 'DEMO-H26-%';

    WITH eliminados AS (
      DELETE FROM estudiante
      WHERE codigo_estudiante LIKE 'DEMO-H26-%'
      RETURNING persona_id
    )
    DELETE FROM persona p
    USING eliminados e
    WHERE p.id = e.persona_id;

    DELETE FROM seccion_grado_anio sg
    USING grado g
    WHERE sg.grado_id = g.id
      AND sg.anio_escolar_id = v_anio_id
      AND g.nombre LIKE 'Grado Demo H26 %';

    DELETE FROM periodo_academico
    WHERE anio_escolar_id = v_anio_id;

    DELETE FROM grado
    WHERE nombre LIKE 'Grado Demo H26 %';

    DELETE FROM anio_escolar
    WHERE id = v_anio_id;
  END IF;
END $$;

COMMIT;

SELECT 'estudiantes demo restantes (esperado: 0)' AS comprobacion, COUNT(*) AS filas
FROM estudiante
WHERE codigo_estudiante LIKE 'DEMO-H26-%';
