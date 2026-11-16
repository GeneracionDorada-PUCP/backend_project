import { ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { LoggerService } from '../../../../common/logger/logger.service.js';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { SeccionesGradoAnioService } from './secciones-grado-anio.service.js';

const SECCION_ID = '11111111-1111-4111-8111-111111111111';
const ANIO_ID = '22222222-2222-4222-8222-222222222222';
const DOCENTE_ID = '33333333-3333-4333-8333-333333333333';
const CUENTA_ID = '44444444-4444-4444-8444-444444444444';
const ROL_TUTOR_ID = '55555555-5555-4555-8555-555555555555';

function registroSeccion(tutorDocenteId: string | null) {
  return {
    id: SECCION_ID,
    nombre: 'A',
    aforo: 30,
    grado_id: 'g1',
    anio_escolar_id: ANIO_ID,
    tutor_docente_id: tutorDocenteId,
    grado: null,
    anio_escolar: null,
    docente: null,
  };
}

interface Opciones {
  /** Tutor que la sección tiene antes de la operación. */
  tutorActual?: string | null;
  /** El docente tiene cuenta de usuario. */
  conCuenta?: boolean;
  /** El rol Tutor existe en la base. */
  rolTutorExiste?: boolean;
  /** Otras secciones de un año no cerrado que el docente sigue tutoreando. */
  otrasTutoriasVigentes?: number;
}

function crearServicio(opciones: Opciones = {}) {
  const {
    tutorActual = null,
    conCuenta = true,
    rolTutorExiste = true,
    otrasTutoriasVigentes = 0,
  } = opciones;
  const tx = {
    seccion_grado_anio: {
      create: vi
        .fn()
        .mockImplementation(({ data }: { data: { tutor_docente_id: string | null } }) =>
          Promise.resolve(registroSeccion(data.tutor_docente_id)),
        ),
      update: vi
        .fn()
        .mockImplementation(({ data }: { data: { tutor_docente_id: string | null } }) =>
          Promise.resolve(registroSeccion(data.tutor_docente_id)),
        ),
      count: vi.fn().mockResolvedValue(otrasTutoriasVigentes),
    },
    cuenta_usuario: {
      findFirst: vi.fn().mockResolvedValue(conCuenta ? { id: CUENTA_ID } : null),
    },
    rol: {
      findFirst: vi.fn().mockResolvedValue(rolTutorExiste ? { id: ROL_TUTOR_ID } : null),
    },
    cuenta_rol: {
      upsert: vi.fn().mockResolvedValue({}),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const prisma = {
    grado: { findFirst: vi.fn().mockResolvedValue({ id: 'g1', vigente: true }) },
    anio_escolar: { findUnique: vi.fn().mockResolvedValue({ id: ANIO_ID }) },
    seccion_grado_anio: {
      findUnique: vi.fn().mockResolvedValue(registroSeccion(tutorActual)),
      findFirst: vi.fn().mockResolvedValue(null),
    },
    docente: { findUnique: vi.fn().mockResolvedValue({ id: DOCENTE_ID, activo: true }) },
    $transaction: vi
      .fn()
      .mockImplementation((operacion: (cliente: typeof tx) => Promise<unknown>) => operacion(tx)),
  };
  const logger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const servicio = new SeccionesGradoAnioService(
    prisma as unknown as PrismaService,
    logger as unknown as LoggerService,
  );
  return { servicio, prisma, tx, logger };
}

describe('SeccionesGradoAnioService.asignarTutor: rol Tutor', () => {
  describe('al asignar la tutoría', () => {
    it('guarda al tutor y le otorga el rol Tutor a su cuenta, en la misma transacción', async () => {
      const { servicio, prisma, tx } = crearServicio();

      await servicio.asignarTutor(SECCION_ID, { docenteId: DOCENTE_ID });

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(tx.seccion_grado_anio.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { tutor_docente_id: DOCENTE_ID } }),
      );
      expect(tx.cuenta_rol.upsert).toHaveBeenCalledExactlyOnceWith({
        where: {
          cuenta_usuario_id_rol_id: { cuenta_usuario_id: CUENTA_ID, rol_id: ROL_TUTOR_ID },
        },
        create: { cuenta_usuario_id: CUENTA_ID, rol_id: ROL_TUTOR_ID },
        update: {},
      });
    });

    it('si el docente no tiene cuenta de usuario asigna la tutoría y no otorga ningún rol', async () => {
      const { servicio, tx } = crearServicio({ conCuenta: false });

      const seccion = await servicio.asignarTutor(SECCION_ID, { docenteId: DOCENTE_ID });

      expect(seccion.tutorDocenteId).toBe(DOCENTE_ID);
      expect(tx.cuenta_rol.upsert).not.toHaveBeenCalled();
    });

    it('si el rol Tutor no existe en la base asigna la tutoría y deja un aviso en el registro', async () => {
      const { servicio, tx, logger } = crearServicio({ rolTutorExiste: false });

      const seccion = await servicio.asignarTutor(SECCION_ID, { docenteId: DOCENTE_ID });

      expect(seccion.tutorDocenteId).toBe(DOCENTE_ID);
      expect(tx.cuenta_rol.upsert).not.toHaveBeenCalled();
      expect(logger.warn).toHaveBeenCalled();
    });

    it('si la sección ya tiene tutor la rechaza sin tocar la base ni los roles', async () => {
      const { servicio, prisma, tx } = crearServicio({ tutorActual: 'otro-docente' });

      await expect(
        servicio.asignarTutor(SECCION_ID, { docenteId: DOCENTE_ID }),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(tx.cuenta_rol.upsert).not.toHaveBeenCalled();
    });
  });

  describe('al quitar la tutoría', () => {
    it('libera la sección y quita el rol Tutor al docente que ya no tutorea nada vigente', async () => {
      const { servicio, tx } = crearServicio({ tutorActual: DOCENTE_ID });

      const seccion = await servicio.asignarTutor(SECCION_ID, { docenteId: null });

      expect(seccion.tutorDocenteId).toBeNull();
      expect(tx.cuenta_rol.deleteMany).toHaveBeenCalledExactlyOnceWith({
        where: { cuenta_usuario_id: CUENTA_ID, rol_id: ROL_TUTOR_ID },
      });
    });

    it('mira solo otras secciones de años no cerrados para decidir si conserva el rol', async () => {
      const { servicio, tx } = crearServicio({ tutorActual: DOCENTE_ID });

      await servicio.asignarTutor(SECCION_ID, { docenteId: null });

      expect(tx.seccion_grado_anio.count).toHaveBeenCalledExactlyOnceWith({
        where: {
          tutor_docente_id: DOCENTE_ID,
          id: { not: SECCION_ID },
          anio_escolar: { activo: { not: 'CERRADO' } },
        },
      });
    });

    it('conserva el rol si el docente sigue siendo tutor de otra sección de un año no cerrado', async () => {
      const { servicio, tx } = crearServicio({ tutorActual: DOCENTE_ID, otrasTutoriasVigentes: 1 });

      await servicio.asignarTutor(SECCION_ID, { docenteId: null });

      expect(tx.cuenta_rol.deleteMany).not.toHaveBeenCalled();
    });

    it('si la sección no tenía tutor la deja igual y no toca ningún rol', async () => {
      const { servicio, tx } = crearServicio({ tutorActual: null });

      await servicio.asignarTutor(SECCION_ID, { docenteId: null });

      expect(tx.cuenta_usuario.findFirst).not.toHaveBeenCalled();
      expect(tx.cuenta_rol.deleteMany).not.toHaveBeenCalled();
    });

    it('si el docente que se quita no tiene cuenta, libera la sección sin tocar roles', async () => {
      const { servicio, tx } = crearServicio({ tutorActual: DOCENTE_ID, conCuenta: false });

      const seccion = await servicio.asignarTutor(SECCION_ID, { docenteId: null });

      expect(seccion.tutorDocenteId).toBeNull();
      expect(tx.cuenta_rol.deleteMany).not.toHaveBeenCalled();
    });
  });
});

describe('SeccionesGradoAnioService: rol Tutor desde la configuración de secciones', () => {
  const DATOS_NUEVA = { nombre: 'A', aforo: 30, gradoId: 'g1', anioEscolarId: ANIO_ID };
  const OTRO_DOCENTE_ID = '66666666-6666-4666-8666-666666666666';

  describe('al crear una sección', () => {
    it('con tutor, crea la sección y le otorga el rol Tutor al docente en la misma transacción', async () => {
      const { servicio, prisma, tx } = crearServicio();

      await servicio.create({ ...DATOS_NUEVA, tutorDocenteId: DOCENTE_ID });

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(tx.seccion_grado_anio.create).toHaveBeenCalledTimes(1);
      expect(tx.cuenta_rol.upsert).toHaveBeenCalledTimes(1);
    });

    it('sin tutor, no toca ningún rol', async () => {
      const { servicio, tx } = crearServicio();

      await servicio.create(DATOS_NUEVA);

      expect(tx.cuenta_usuario.findFirst).not.toHaveBeenCalled();
      expect(tx.cuenta_rol.upsert).not.toHaveBeenCalled();
    });
  });

  describe('al actualizar una sección', () => {
    it('sin mencionar al tutor, no toca ningún rol', async () => {
      const { servicio, tx } = crearServicio({ tutorActual: DOCENTE_ID });

      await servicio.update(SECCION_ID, { nombre: 'B' });

      expect(tx.cuenta_rol.upsert).not.toHaveBeenCalled();
      expect(tx.cuenta_rol.deleteMany).not.toHaveBeenCalled();
    });

    it('al poner un tutor en una sección sin tutor, le otorga el rol', async () => {
      const { servicio, tx } = crearServicio({ tutorActual: null });

      await servicio.update(SECCION_ID, { tutorDocenteId: DOCENTE_ID });

      expect(tx.cuenta_rol.upsert).toHaveBeenCalledTimes(1);
      expect(tx.cuenta_rol.deleteMany).not.toHaveBeenCalled();
    });

    it('al cambiar de tutor, le otorga el rol al nuevo y se lo quita al anterior', async () => {
      const { servicio, tx } = crearServicio({ tutorActual: DOCENTE_ID });

      await servicio.update(SECCION_ID, { tutorDocenteId: OTRO_DOCENTE_ID });

      expect(tx.cuenta_rol.deleteMany).toHaveBeenCalledTimes(1);
      expect(tx.cuenta_rol.upsert).toHaveBeenCalledTimes(1);
    });

    it('al dejar la sección sin tutor, le quita el rol al anterior', async () => {
      const { servicio, tx } = crearServicio({ tutorActual: DOCENTE_ID });

      await servicio.update(SECCION_ID, { tutorDocenteId: null });

      expect(tx.cuenta_rol.deleteMany).toHaveBeenCalledTimes(1);
      expect(tx.cuenta_rol.upsert).not.toHaveBeenCalled();
    });

    it('al guardar con el mismo tutor, no le quita el rol y se lo asegura', async () => {
      const { servicio, tx } = crearServicio({ tutorActual: DOCENTE_ID });

      await servicio.update(SECCION_ID, { tutorDocenteId: DOCENTE_ID });

      expect(tx.cuenta_rol.deleteMany).not.toHaveBeenCalled();
      expect(tx.cuenta_rol.upsert).toHaveBeenCalledTimes(1);
    });
  });
});
