-- =====================================================================
-- DATOS DE DEMOSTRACIÓN — Proceso de matrícula (Iteración 1, módulo Administración)
-- HU: AD-H02, AD-H01, AD-H04, AD-H05, AD-H06
--
-- Uso (sobre una BD creada con script_bd_actualizada.sql):
--   psql "$DATABASE_URL" -f prisma/seeds/datos-demo-matricula.sql
--
-- Crea: roles, una institución, la política de promoción, los años 2026 (ACTIVO) y
-- 2027 (POR_ABRIR), los grados de 1.º a 5.º de secundaria, secciones A y B por grado y año,
-- las tarifas de matrícula/pensiones de ambos años con su cronograma, una cuenta de
-- Administrador, dos familias con cuenta de apoderado y estudiantes matriculados en 2026:
--   - Familia Ramos Torres (Carmen): Lucía (1.º, al día) y Mateo (3.º, al día) -> pueden
--     iniciar la matrícula 2027 por continuidad. Carmen también puede inscribir un hijo nuevo.
--   - Familia Salas Rojas (Jorge): Diego (1.º) con una pensión vencida -> impedimento.
--   - Rodrigo Morales (3.º): ya envió su ficha 2027 -> aparece "Pendiente de validación".
--
-- Cuentas de prueba:
--   Administrador:  admin@colegio.edu.pe       /  Admin2026!
--   Apoderada:      carmen.torres@correo.com   /  Apoderado2026!
--   Apoderado:      jorge.salas@correo.com     /  Apoderado2026!
-- Es idempotente: usa ON CONFLICT y UUID fijos, así que puede ejecutarse varias veces.
-- NO usar en producción.
-- =====================================================================
BEGIN;

-- ---------- Roles del sistema ----------
INSERT INTO rol (nombre, descripcion, es_sistema) VALUES
  ('Director', 'Dirección del colegio', TRUE),
  ('Administrador', 'Encargado de administración', TRUE),
  ('Docente', 'Docente de aula', TRUE),
  ('Tutor', 'Docente tutor de sección', TRUE),
  ('Estudiante', 'Estudiante', TRUE),
  ('Apoderado', 'Padre, madre o tutor legal', TRUE)
ON CONFLICT (nombre) DO NOTHING;

-- ---------- Institución, política y años escolares ----------
INSERT INTO institucion (id, nombre, codigo_modular, direccion, telefono, correo) VALUES
  ('a0000000-0000-4000-8000-000000000001', 'Colegio San Martín', '0123456',
   'Av. Universitaria 1801, San Miguel', '016261000', 'informes@colegio.edu.pe')
ON CONFLICT (codigo_modular) DO NOTHING;

INSERT INTO politica_promocion (id, nombre, version, fecha_vigencia_inicio, fuente_normativa) VALUES
  ('a0000000-0000-4000-8000-000000000002', 'Promoción secundaria EBR', '2026.1', '2026-01-01',
   'RVM 094-2020-MINEDU')
ON CONFLICT (id) DO NOTHING;

INSERT INTO anio_escolar (id, institucion_id, politica_promocion_id, anio, fecha_inicio, fecha_fin, activo, num_periodos) VALUES
  ('a0000000-0000-4000-8000-000000002026', 'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000002', 2026, '2026-03-02', '2026-12-18', 'ACTIVO', 'BIMESTRE'),
  ('a0000000-0000-4000-8000-000000002027', 'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000002', 2027, '2027-03-01', '2027-12-17', 'POR_ABRIR', 'BIMESTRE')
ON CONFLICT (institucion_id, anio) DO NOTHING;

-- ---------- Grados (el orden de la secuencia se toma de edad_inferior) ----------
INSERT INTO grado (id, nombre, edad_inferior, edad_superior) VALUES
  ('b0000000-0000-4000-8000-000000000001', '1.º de secundaria', 11, 12),
  ('b0000000-0000-4000-8000-000000000002', '2.º de secundaria', 12, 13),
  ('b0000000-0000-4000-8000-000000000003', '3.º de secundaria', 13, 14),
  ('b0000000-0000-4000-8000-000000000004', '4.º de secundaria', 14, 15),
  ('b0000000-0000-4000-8000-000000000005', '5.º de secundaria', 15, 16)
ON CONFLICT (id) DO NOTHING;

-- ---------- Secciones A y B por grado en 2026 y 2027 (aforo 30; 1.º A 2027 con aforo 2) ----------
INSERT INTO seccion_grado_anio (id, anio_escolar_id, grado_id, nombre, aforo)
SELECT
  ('c' || right(a.anio::text, 1) || g.n || s.n || '0000-0000-4000-8000-000000000000')::uuid,
  a.id, g.id, s.nombre,
  CASE WHEN a.anio = 2027 AND g.n = '1' AND s.nombre = 'A' THEN 2 ELSE 30 END
FROM (VALUES ('a0000000-0000-4000-8000-000000002026'::uuid, 2026),
             ('a0000000-0000-4000-8000-000000002027'::uuid, 2027)) AS a(id, anio)
CROSS JOIN (VALUES ('b0000000-0000-4000-8000-000000000001'::uuid, '1'),
                   ('b0000000-0000-4000-8000-000000000002'::uuid, '2'),
                   ('b0000000-0000-4000-8000-000000000003'::uuid, '3'),
                   ('b0000000-0000-4000-8000-000000000004'::uuid, '4'),
                   ('b0000000-0000-4000-8000-000000000005'::uuid, '5')) AS g(id, n)
CROSS JOIN (VALUES ('A', '1'), ('B', '2')) AS s(nombre, n)
ON CONFLICT (anio_escolar_id, grado_id, nombre) DO NOTHING;

-- ---------- Tarifas (CF-H05): matrícula, pensión y cronograma de 10 cuotas ----------
INSERT INTO configuracion_pensiones (id, anio_escolar_id, monto_matricula, monto_pension, porcentaje_mora, numero_pensiones, aplica_mora, dias_gracia) VALUES
  ('d0000000-0000-4000-8000-000000002026', 'a0000000-0000-4000-8000-000000002026', 300.00, 420.00, 2.00, 10, TRUE, 5),
  ('d0000000-0000-4000-8000-000000002027', 'a0000000-0000-4000-8000-000000002027', 350.00, 450.00, 2.00, 10, TRUE, 5)
ON CONFLICT (anio_escolar_id) DO NOTHING;

INSERT INTO cronograma_pension (configuracion_pensiones_id, numero_cuota, concepto, fecha_vencimiento)
SELECT c.id, m.n,
       'Pensión de ' || m.mes || ' ' || c.anio,
       make_date(c.anio, m.n + 2, CASE WHEN m.n + 2 = 12 THEN 15 ELSE 28 END)
FROM (VALUES ('d0000000-0000-4000-8000-000000002026'::uuid, 2026),
             ('d0000000-0000-4000-8000-000000002027'::uuid, 2027)) AS c(id, anio)
CROSS JOIN (VALUES (1, 'marzo'), (2, 'abril'), (3, 'mayo'), (4, 'junio'), (5, 'julio'),
                   (6, 'agosto'), (7, 'septiembre'), (8, 'octubre'), (9, 'noviembre'),
                   (10, 'diciembre')) AS m(n, mes)
ON CONFLICT (configuracion_pensiones_id, numero_cuota) DO NOTHING;

-- ---------- Administrador de prueba ----------
INSERT INTO persona (id, nombres, apellido_paterno, apellido_materno, dni, fecha_nacimiento, correo) VALUES
  ('e0000000-0000-4000-8000-000000000001', 'Rosa', 'Quispe', 'Huamán', '40000001', '1985-06-10',
   'admin@colegio.edu.pe')
ON CONFLICT (id) DO NOTHING;

INSERT INTO cuenta_usuario (id, persona_id, correo_acceso, contrasena_hash, estado, correo_confirmado) VALUES
  ('e0000000-0000-4000-8000-000000000101', 'e0000000-0000-4000-8000-000000000001',
   'admin@colegio.edu.pe', '$2b$10$rrRf/YaTPsJggPs6wZN8SOeadzL2DobmmRkA3.xkwcQmTlDjS5bDC',
   'ACTIVA', TRUE)
ON CONFLICT (persona_id) DO NOTHING;

INSERT INTO cuenta_rol (cuenta_usuario_id, rol_id)
SELECT 'e0000000-0000-4000-8000-000000000101', id FROM rol WHERE nombre = 'Administrador'
ON CONFLICT DO NOTHING;

-- ---------- Familias y estudiantes de 2026 (continuidad, AD-H01) ----------
-- Lucía y Mateo (hijos de Carmen): al día -> pueden iniciar la matrícula 2027.
-- Diego (hijo de Jorge): pensión de marzo vencida -> impedimento administrativo.
-- Rodrigo (hijo de Ana, sin cuenta): ya envió su ficha 2027 -> pendiente de validación.
INSERT INTO persona (id, nombres, apellido_paterno, apellido_materno, dni, fecha_nacimiento, genero) VALUES
  ('e0000000-0000-4000-8000-000000000011', 'Lucía', 'Ramos', 'Torres', '71000011', '2014-02-20', 'Femenino'),
  ('e0000000-0000-4000-8000-000000000012', 'Diego', 'Salas', 'Rojas', '71000012', '2014-07-03', 'Masculino'),
  ('e0000000-0000-4000-8000-000000000013', 'Mateo', 'Ramos', 'Torres', '71000013', '2012-05-12', 'Masculino'),
  ('e0000000-0000-4000-8000-000000000014', 'Rodrigo', 'Morales', 'Alarcón', '75102938', '2012-09-30', 'Masculino'),
  ('e0000000-0000-4000-8000-000000000021', 'Carmen', 'Torres', 'Vega', '41000021', '1984-09-12', 'Femenino'),
  ('e0000000-0000-4000-8000-000000000022', 'Jorge', 'Salas', 'Mendoza', '41000022', '1982-01-25', 'Masculino'),
  ('e0000000-0000-4000-8000-000000000023', 'Ana', 'Alarcón', 'Ruiz', '41000023', '1986-03-08', 'Femenino')
ON CONFLICT (id) DO NOTHING;
UPDATE persona SET correo = 'carmen.torres@correo.com', telefono = '987654321'
WHERE id = 'e0000000-0000-4000-8000-000000000021';
UPDATE persona SET correo = 'jorge.salas@correo.com', telefono = '912000222'
WHERE id = 'e0000000-0000-4000-8000-000000000022';
UPDATE persona SET telefono = '987654321'
WHERE id IN ('e0000000-0000-4000-8000-000000000011', 'e0000000-0000-4000-8000-000000000013');
UPDATE persona SET telefono = '914555890'
WHERE id = 'e0000000-0000-4000-8000-000000000014';

INSERT INTO estudiante (id, persona_id, codigo_estudiante) VALUES
  ('f0000000-0000-4000-8000-000000000011', 'e0000000-0000-4000-8000-000000000011', 'EST-2026-71000011'),
  ('f0000000-0000-4000-8000-000000000012', 'e0000000-0000-4000-8000-000000000012', 'EST-2026-71000012'),
  ('f0000000-0000-4000-8000-000000000013', 'e0000000-0000-4000-8000-000000000013', 'EST-2026-71000013'),
  ('f0000000-0000-4000-8000-000000000014', 'e0000000-0000-4000-8000-000000000014', 'EST-2026-75102938')
ON CONFLICT DO NOTHING;

INSERT INTO apoderado (id, persona_id) VALUES
  ('f0000000-0000-4000-8000-000000000021', 'e0000000-0000-4000-8000-000000000021'),
  ('f0000000-0000-4000-8000-000000000022', 'e0000000-0000-4000-8000-000000000022'),
  ('f0000000-0000-4000-8000-000000000023', 'e0000000-0000-4000-8000-000000000023')
ON CONFLICT DO NOTHING;

INSERT INTO estudiante_apoderado (estudiante_id, apoderado_id, parentesco, es_principal) VALUES
  ('f0000000-0000-4000-8000-000000000011', 'f0000000-0000-4000-8000-000000000021', 'MADRE', TRUE),
  ('f0000000-0000-4000-8000-000000000013', 'f0000000-0000-4000-8000-000000000021', 'MADRE', TRUE),
  ('f0000000-0000-4000-8000-000000000012', 'f0000000-0000-4000-8000-000000000022', 'PADRE', TRUE),
  ('f0000000-0000-4000-8000-000000000014', 'f0000000-0000-4000-8000-000000000023', 'MADRE', TRUE)
ON CONFLICT DO NOTHING;

-- Cuentas de los apoderados (TR-H10). Contraseña de ambas: Apoderado2026!
INSERT INTO cuenta_usuario (id, persona_id, correo_acceso, contrasena_hash, estado, correo_confirmado) VALUES
  ('e0000000-0000-4000-8000-000000000121', 'e0000000-0000-4000-8000-000000000021',
   'carmen.torres@correo.com', '$2b$10$9tRkycZ8jvnptySfCPpF6u5GyCSWjPj9FR1Z1K9jPmBOloLk89Zwu',
   'ACTIVA', TRUE),
  ('e0000000-0000-4000-8000-000000000122', 'e0000000-0000-4000-8000-000000000022',
   'jorge.salas@correo.com', '$2b$10$9tRkycZ8jvnptySfCPpF6u5GyCSWjPj9FR1Z1K9jPmBOloLk89Zwu',
   'ACTIVA', TRUE)
ON CONFLICT (persona_id) DO NOTHING;

INSERT INTO cuenta_rol (cuenta_usuario_id, rol_id)
SELECT c.id, r.id
FROM (VALUES ('e0000000-0000-4000-8000-000000000121'::uuid),
             ('e0000000-0000-4000-8000-000000000122'::uuid)) AS c(id)
CROSS JOIN rol r WHERE r.nombre = 'Apoderado'
ON CONFLICT DO NOTHING;

INSERT INTO ficha_complementaria (estudiante_id, domicilio_familiar, talla_cm, peso_kg, grupo_sanguineo, seguro_medico, exoneracion_religion) VALUES
  ('f0000000-0000-4000-8000-000000000011', 'Jr. Los Pinos 456, San Miguel', 150, 42, 'O+', 'EsSalud', TRUE),
  ('f0000000-0000-4000-8000-000000000013', 'Jr. Los Pinos 456, San Miguel', 162, 54.5, 'A+', 'EsSalud', FALSE),
  ('f0000000-0000-4000-8000-000000000014', 'Jr. Las Palmeras 124 - San Borja', 165, 58, 'O+', 'Rimac EPS', FALSE)
ON CONFLICT (estudiante_id) DO NOTHING;

-- Matrículas 2026 (1.º A, 3.º A) confirmadas
INSERT INTO matricula (id, seccion_grado_anio_id, anio_escolar_id, estudiante_id, porcentaje_descuento, monto_total, estado, fecha_conformidad) VALUES
  ('f1000000-0000-4000-8000-000000000011', 'c6110000-0000-4000-8000-000000000000',
   'a0000000-0000-4000-8000-000000002026', 'f0000000-0000-4000-8000-000000000011', 10, 270.00,
   'CONFIRMADA', '2026-02-15 10:00:00-05'),
  ('f1000000-0000-4000-8000-000000000012', 'c6110000-0000-4000-8000-000000000000',
   'a0000000-0000-4000-8000-000000002026', 'f0000000-0000-4000-8000-000000000012', 0, 300.00,
   'CONFIRMADA', '2026-02-15 10:00:00-05'),
  ('f1000000-0000-4000-8000-000000000013', 'c6310000-0000-4000-8000-000000000000',
   'a0000000-0000-4000-8000-000000002026', 'f0000000-0000-4000-8000-000000000013', 10, 270.00,
   'CONFIRMADA', '2026-02-15 10:00:00-05'),
  ('f1000000-0000-4000-8000-000000000014', 'c6310000-0000-4000-8000-000000000000',
   'a0000000-0000-4000-8000-000000002026', 'f0000000-0000-4000-8000-000000000014', 0, 300.00,
   'CONFIRMADA', '2026-02-16 11:30:00-05')
ON CONFLICT (estudiante_id, anio_escolar_id) DO NOTHING;

-- Obligaciones 2026: derecho de matrícula pagado; Diego debe la pensión de marzo (vencida)
INSERT INTO obligacion_pago (id, matricula_id, anio_escolar_id, concepto, tipo_pago, monto_base, descuento_aplicado, monto_total, fecha_limite_pago, estado_obligacion, numero_cuota) VALUES
  ('f2000000-0000-4000-8000-000000000011', 'f1000000-0000-4000-8000-000000000011',
   'a0000000-0000-4000-8000-000000002026', 'Derecho de matrícula 2026', 'MATRICULA', 300, 30, 270,
   '2026-03-02', 'PAGADO', NULL),
  ('f2000000-0000-4000-8000-000000000012', 'f1000000-0000-4000-8000-000000000012',
   'a0000000-0000-4000-8000-000000002026', 'Derecho de matrícula 2026', 'MATRICULA', 300, 0, 300,
   '2026-03-02', 'PAGADO', NULL),
  ('f2000000-0000-4000-8000-000000000013', 'f1000000-0000-4000-8000-000000000012',
   'a0000000-0000-4000-8000-000000002026', 'Pensión de marzo 2026', 'PENSION', 420, 0, 420,
   '2026-03-28', 'VENCIDO', 1),
  ('f2000000-0000-4000-8000-000000000014', 'f1000000-0000-4000-8000-000000000013',
   'a0000000-0000-4000-8000-000000002026', 'Derecho de matrícula 2026', 'MATRICULA', 300, 30, 270,
   '2026-03-02', 'PAGADO', NULL),
  ('f2000000-0000-4000-8000-000000000015', 'f1000000-0000-4000-8000-000000000014',
   'a0000000-0000-4000-8000-000000002026', 'Derecho de matrícula 2026', 'MATRICULA', 300, 0, 300,
   '2026-03-02', 'PAGADO', NULL)
ON CONFLICT (id) DO NOTHING;

-- Pensiones 2026 de Lucía para el estado de cuenta: marzo a octubre pagadas,
-- noviembre y diciembre pendientes (aún no vencen)
INSERT INTO obligacion_pago (id, matricula_id, anio_escolar_id, concepto, tipo_pago, monto_base, descuento_aplicado, monto_total, fecha_limite_pago, estado_obligacion, numero_cuota)
SELECT ('f3000000-0000-4000-8000-0000000001' || lpad(c.numero_cuota::text, 2, '0'))::uuid,
       'f1000000-0000-4000-8000-000000000011', 'a0000000-0000-4000-8000-000000002026',
       c.concepto, 'PENSION', 420, 42, 378, c.fecha_vencimiento,
       CASE WHEN c.numero_cuota <= 8 THEN 'PAGADO'::estado_obligacion ELSE 'PENDIENTE'::estado_obligacion END,
       c.numero_cuota
FROM cronograma_pension c
WHERE c.configuracion_pensiones_id = 'd0000000-0000-4000-8000-000000002026'
ON CONFLICT (id) DO NOTHING;

-- ---------- Ficha 2027 de Rodrigo enviada por su madre: pendiente de validación ----------
-- La ficha propuesta se guarda en log_auditoria (ver GUIA_INTEGRACION.md, decisión 1)
INSERT INTO matricula (id, seccion_grado_anio_id, anio_escolar_id, estudiante_id, porcentaje_descuento, monto_total, estado, fecha_conformidad) VALUES
  ('f1000000-0000-4000-8000-000000000024', NULL, 'a0000000-0000-4000-8000-000000002027',
   'f0000000-0000-4000-8000-000000000014', 0, 350.00, 'PENDIENTE', '2026-10-10 09:15:00-05')
ON CONFLICT (estudiante_id, anio_escolar_id) DO NOTHING;

INSERT INTO log_auditoria (id, cuenta_usuario_id, fecha_hora, accion, entidad_afectada, entidad_id, datos_antes, datos_despues, resultado) VALUES
  ('f4000000-0000-4000-8000-000000000024', NULL, '2026-10-10 09:15:00-05',
   'MATRICULA_SOLICITUD_ENVIADA', 'matricula', 'f1000000-0000-4000-8000-000000000024',
   '{"domicilioFamiliar":"Jr. Las Palmeras 124 - San Borja","telefonoContacto":"914555890","contactoEmergencia":{"nombreCompleto":"","parentesco":"OTRO","dni":"","telefono":""},"tallaCm":165,"pesoKg":58,"grupoSanguineo":"O+","alergias":null,"condicionesMedicas":null,"seguroMedico":"Rimac EPS","exoneracionReligion":false,"exoneracionEducacionFisica":false}',
   '{"matriculaId":"f1000000-0000-4000-8000-000000000024","tipo":"CONTINUIDAD","gradoDestinoId":"b0000000-0000-4000-8000-000000000004","gradoDestinoNombre":"4.º de secundaria","matriculaOrigenId":"f1000000-0000-4000-8000-000000000014","anterior":{"domicilioFamiliar":"Jr. Las Palmeras 124 - San Borja","telefonoContacto":"914555890","contactoEmergencia":{"nombreCompleto":"","parentesco":"OTRO","dni":"","telefono":""},"tallaCm":165,"pesoKg":58,"grupoSanguineo":"O+","alergias":null,"condicionesMedicas":null,"seguroMedico":"Rimac EPS","exoneracionReligion":false,"exoneracionEducacionFisica":false},"propuesta":{"domicilioFamiliar":"Av. Los Olivos 450 - Surco","telefonoContacto":"987654321","contactoEmergencia":{"nombreCompleto":"Ana Alarcón Ruiz","parentesco":"MADRE","dni":"41000023","telefono":"912345678"},"tallaCm":168,"pesoKg":60,"grupoSanguineo":"O+","alergias":"Alérgico a la penicilina","condicionesMedicas":null,"seguroMedico":"Rimac EPS","exoneracionReligion":false,"exoneracionEducacionFisica":false},"certificadoEducacionFisica":null,"documentos":[],"enviadoPor":"Ana Alarcón Ruiz","cuentaUsuarioId":"","fechaEnvio":"2026-10-10T14:15:00.000Z"}',
   'EXITO')
ON CONFLICT (id) DO NOTHING;

COMMIT;
