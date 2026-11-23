-- Fixture local para demostrar AC-H26 mediante el cierre general.
-- Para la demostración solicitada: se ejecuta en colegio_db y crea datos aislados para 2099.
-- Crea un año futuro aislado con un estudiante, una competencia y cuatro periodos.
-- Los resultados por periodo son C, B, B, A; la nota anual esperada es A.
-- La asignación del cuarto periodo se prepara como FINALIZADO para aislar la demostración H26.
-- No crea filas en nota_competencia_anual: esa fila debe crearla el backend al cerrar P4.

BEGIN;

DO $$
DECLARE
  v_institucion_id uuid;
  v_politica_id uuid;
  v_area_id uuid;
  v_docente_id uuid;
  v_anio_id uuid := gen_random_uuid();
  v_grado_id uuid := gen_random_uuid();
  v_seccion_id uuid := gen_random_uuid();
  v_persona_id uuid := gen_random_uuid();
  v_estudiante_id uuid := gen_random_uuid();
  v_matricula_id uuid := gen_random_uuid();
  v_competencia_id uuid := gen_random_uuid();
  v_componente_id uuid := gen_random_uuid();
  v_horario_id uuid := gen_random_uuid();
  v_asignacion_id uuid := gen_random_uuid();
  v_periodo_ids uuid[] := ARRAY[gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid()];
  v_nombres text := 'Estudiante Demo';
  v_apellido text := 'H26';
  v_sufijo text := to_char(clock_timestamp(), 'YYMMDDHH24MISS');
  v_dni text := '9' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 14);
  v_ciclo text := 'DEMO-H26';
  v_anio integer := 2099;
  v_i integer;
BEGIN
  IF current_database() <> 'colegio_db' THEN
    RAISE EXCEPTION 'Base inesperada: %. Este script espera la base colegio_db.', current_database();
  END IF;

  SELECT id INTO v_institucion_id FROM institucion ORDER BY nombre LIMIT 1;
  SELECT id INTO v_politica_id
    FROM politica_promocion
   WHERE estado = 'VIGENTE'
   ORDER BY fecha_vigencia_inicio DESC
   LIMIT 1;
  SELECT id INTO v_area_id
    FROM area_curricular
   WHERE fecha_eliminacion IS NULL
   ORDER BY nombre
   LIMIT 1;
  SELECT id INTO v_docente_id
    FROM docente
   WHERE activo = TRUE
   ORDER BY codigo_docente
   LIMIT 1;

  IF v_institucion_id IS NULL OR v_politica_id IS NULL OR v_area_id IS NULL OR v_docente_id IS NULL THEN
    RAISE EXCEPTION 'La copia local necesita institución, política vigente, área curricular y docente activo.';
  END IF;
  IF EXISTS (SELECT 1 FROM anio_escolar WHERE institucion_id = v_institucion_id AND anio = v_anio) THEN
    RAISE EXCEPTION 'Ya existe el año demo 2099 en esta institución. Restaura la copia local antes de volver a ejecutar el fixture.';
  END IF;

  INSERT INTO anio_escolar
    (id, institucion_id, politica_promocion_id, anio, fecha_inicio, fecha_fin, activo, num_periodos)
  VALUES
    (v_anio_id, v_institucion_id, v_politica_id, v_anio, DATE '2099-03-01', DATE '2099-12-20', 'POR_ABRIR', 'BIMESTRE');

  INSERT INTO grado (id, nombre, edad_inferior, edad_superior)
  VALUES (v_grado_id, 'Grado Demo H26 ' || v_sufijo, 16, 17);

  INSERT INTO seccion_grado_anio (id, anio_escolar_id, grado_id, nombre, aforo)
  VALUES (v_seccion_id, v_anio_id, v_grado_id, 'A', 10);

  INSERT INTO persona (id, nombres, apellido_paterno, apellido_materno, dni, fecha_nacimiento, correo)
  VALUES (
    v_persona_id,
    v_nombres,
    v_apellido,
    'PRUEBA',
    v_dni,
    DATE '2082-06-15',
    'demo-h26-' || v_sufijo || '@example.test'
  );

  INSERT INTO estudiante (id, persona_id, codigo_estudiante)
  VALUES (v_estudiante_id, v_persona_id, 'DEMO-H26-' || v_sufijo);

  INSERT INTO matricula
    (id, seccion_grado_anio_id, anio_escolar_id, estudiante_id, porcentaje_descuento, monto_total, estado, fecha_conformidad)
  VALUES
    (v_matricula_id, v_seccion_id, v_anio_id, v_estudiante_id, 0, 0, 'CONFIRMADA', now());

  INSERT INTO competencia (id, area_curricular_id, nombre, descripcion, ciclo)
  VALUES (
    v_competencia_id,
    v_area_id,
    'Competencia de demostración H26 ' || v_sufijo,
    'Competencia aislada para comprobar la consolidación anual automática.',
    v_ciclo
  );

  INSERT INTO componente_curricular
    (id, area_curricular_id, horas_semanas, nombre, codigo, anio_inicio, anio_fin)
  VALUES (
    v_componente_id,
    v_area_id,
    1,
    'Curso Demo H26 ' || v_sufijo,
    'H26-' || v_sufijo,
    v_anio,
    v_anio
  );

  INSERT INTO componente_grado (componente_curricular_id, grado_id)
  VALUES (v_componente_id, v_grado_id);

  INSERT INTO componente_grado_competencia
    (componente_curricular_id, grado_id, competencia_id, ciclo_aplicable)
  VALUES (v_componente_id, v_grado_id, v_competencia_id, v_ciclo);

  INSERT INTO docente_componente (docente_id, componente_curricular_id)
  VALUES (v_docente_id, v_componente_id);

  INSERT INTO horario (id, seccion_grado_anio_id, estado)
  VALUES (v_horario_id, v_seccion_id, 'PUBLICADO');

  INSERT INTO asignacion_curso (id, horario_id, docente_id, componente_curricular_id)
  VALUES (v_asignacion_id, v_horario_id, v_docente_id, v_componente_id);

  FOR v_i IN 1..4 LOOP
    INSERT INTO periodo_academico
      (id, anio_escolar_id, fecha_inicio, fecha_fin, orden, estado, fecha_cierre)
    VALUES (
      v_periodo_ids[v_i],
      v_anio_id,
      make_date(v_anio, 3 + ((v_i - 1) * 2), 1),
      (make_date(v_anio, 3 + ((v_i - 1) * 2), 1) + INTERVAL '2 months - 1 day')::date,
      v_i,
      CASE WHEN v_i < 4 THEN 'CERRADO'::estado_periodo ELSE 'ABIERTO'::estado_periodo END,
      CASE WHEN v_i < 4 THEN (make_date(v_anio, 3 + ((v_i - 1) * 2), 1) + INTERVAL '2 months - 1 day')::timestamptz ELSE NULL END
    );
  END LOOP;

  INSERT INTO nota_competencia_periodo
    (competencia_id, periodo_academico_id, nivel_logro_id, matricula_id, promedio_ordinal, estado)
  SELECT
    v_competencia_id,
    v_periodo_ids[x.orden],
    nl.id,
    v_matricula_id,
    nl.valor_ordinal,
    'CALIFICADO'
  FROM (VALUES (1, 'C'), (2, 'B'), (3, 'B'), (4, 'A')) AS x(orden, nivel)
  JOIN nivel_logro nl ON nl.nombre = x.nivel;

  -- Precondición para probar el cierre del Director centrado en H26.
  -- Se deja el periodo 4 abierto y la asignación finalizada; H25 no se está probando con este fixture.
  INSERT INTO estado_asignacion_periodo
    (asignacion_curso_id, periodo_academico_id, estado, finalizado_por_id, fecha_finalizacion)
  VALUES (v_asignacion_id, v_periodo_ids[4], 'FINALIZADO', NULL, now());

  RAISE NOTICE 'H26 fixture creado. Año=%, estudiante=%, matrícula=%, competencia=%, asignación=%, último_periodo=%',
    v_anio, 'DEMO-H26-' || v_sufijo, v_matricula_id, v_competencia_id, v_asignacion_id, v_periodo_ids[4];
END $$;

COMMIT;

-- Resultado inicial esperado: no hay fila anual para el estudiante demo.
SELECT
  e.codigo_estudiante,
  c.nombre AS competencia,
  nl.nombre AS nota_anual
FROM matricula m
JOIN estudiante e ON e.id = m.estudiante_id
JOIN nota_competencia_anual nca ON nca.matricula_id = m.id
JOIN competencia c ON c.id = nca.competencia_id
JOIN nivel_logro nl ON nl.id = nca.nivel_logro_id
WHERE e.codigo_estudiante LIKE 'DEMO-H26-%'
  AND m.anio_escolar_id = (SELECT id FROM anio_escolar WHERE anio = 2099 LIMIT 1);

-- Historial preparado: P1 C, P2 B, P3 B, P4 A.
SELECT
  e.codigo_estudiante,
  c.nombre AS competencia,
  pa.orden AS periodo,
  ncp.estado,
  nl.nombre AS nivel
FROM nota_competencia_periodo ncp
JOIN matricula m ON m.id = ncp.matricula_id
JOIN estudiante e ON e.id = m.estudiante_id
JOIN competencia c ON c.id = ncp.competencia_id
JOIN periodo_academico pa ON pa.id = ncp.periodo_academico_id
LEFT JOIN nivel_logro nl ON nl.id = ncp.nivel_logro_id
WHERE e.codigo_estudiante LIKE 'DEMO-H26-%'
  AND pa.anio_escolar_id = (SELECT id FROM anio_escolar WHERE anio = 2099 LIMIT 1)
ORDER BY pa.orden;
