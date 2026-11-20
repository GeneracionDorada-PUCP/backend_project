import { ConflictException, UnprocessableEntityException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import bcrypt from 'bcrypt';
import { describe, expect, it, vi } from 'vitest';
import type { MailService } from '../../../../../common/mail/mail.service.js';
import type { PrismaService } from '../../../../../prisma/prisma.service.js';
import type { AlmacenDocumentos } from '../../dominio/almacen-documentos.js';
import type { DatosRegistroEstudianteAdmin } from '../../dominio/matricula.types.js';
import type { RepositorioSolicitudes } from '../../dominio/repositorio-solicitudes.js';
import { GestionMatriculasService } from '../gestion-matriculas.service.js';
import type { ProcesoMatriculaService } from '../proceso-matricula.service.js';
import type { ReglasMatriculaService } from '../reglas-matricula.service.js';

const ANIO_ID = '32b035fd-f6f4-4310-a2aa-2b9cf61b00a2';

function datosCrear(
  extra: Partial<DatosRegistroEstudianteAdmin> = {},
): DatosRegistroEstudianteAdmin {
  return {
    dniEstudiante: '90000003',
    nombresEstudiante: 'Lucia',
    apellidoPaternoEstudiante: 'Prueba',
    apellidoMaternoEstudiante: '',
    fechaNacimientoEstudiante: new Date('2012-05-10'),
    gradoId: 'grado-2do',
    anioEscolarId: ANIO_ID,
    parentesco: 'MADRE',
    modoApoderado: 'CREAR',
    dniApoderado: '80000004',
    nombresApoderado: 'Rosa',
    apellidoPaternoApoderado: 'Prueba',
    fechaNacimientoApoderado: new Date('1985-03-20'),
    correoApoderado: '  Rosa.Prueba@Correo.com ',
    telefonoApoderado: '',
    ...extra,
  };
}

function crearServicio(opciones: { anio?: unknown; apoderadoExistente?: unknown } = {}) {
  const tx = {
    persona: {
      create: vi
        .fn()
        .mockResolvedValueOnce({ id: 'persona-estudiante' })
        .mockResolvedValueOnce({ id: 'persona-apoderado' }),
    },
    estudiante: { create: vi.fn().mockResolvedValue({ id: 'estudiante-1' }) },
    apoderado: {
      create: vi.fn().mockResolvedValue({ id: 'apoderado-nuevo' }),
      findFirst: vi.fn().mockResolvedValue(opciones.apoderadoExistente ?? null),
    },
    cuenta_usuario: { create: vi.fn().mockResolvedValue({ id: 'cuenta-1' }) },
    cuenta_rol: { create: vi.fn().mockResolvedValue({}) },
    estudiante_apoderado: { create: vi.fn().mockResolvedValue({}) },
    seccion_grado_anio: { findFirst: vi.fn().mockResolvedValue({ id: 'seccion-a' }) },
    matricula: { create: vi.fn().mockResolvedValue({ id: 'matricula-1' }) },
  };
  const prisma = {
    anio_escolar: {
      findUnique: vi
        .fn()
        .mockResolvedValue(
          opciones.anio === undefined
            ? { id: ANIO_ID, anio: 2026, activo: 'ACTIVO' }
            : opciones.anio,
        ),
    },
    rol: { findFirst: vi.fn().mockResolvedValue({ id: 'rol-apoderado' }) },
    $transaction: vi.fn((operacion: (cliente: typeof tx) => Promise<unknown>) => operacion(tx)),
  };
  const mailService = {
    enviarCredencialesIniciales: vi.fn().mockResolvedValue({ exito: true }),
  };
  const servicio = new GestionMatriculasService(
    prisma as unknown as PrismaService,
    {
      asignarSeccionEquilibrada: vi.fn().mockResolvedValue({ id: 'seccion-a' }),
    } as unknown as ReglasMatriculaService,
    {} as ProcesoMatriculaService,
    {} as RepositorioSolicitudes,
    {} as AlmacenDocumentos,
    mailService as unknown as MailService,
  );
  return { servicio, prisma, tx, mailService };
}

describe('GestionMatriculasService.registrarEstudianteAdmin', () => {
  it('crea la cuenta del apoderado con la contraseña acordada y envía las credenciales por correo', async () => {
    const { servicio, tx, mailService } = crearServicio();

    const resultado = await servicio.registrarEstudianteAdmin(datosCrear());

    // Se quitan los espacios pero se conservan las mayúsculas, como las compara el login
    expect(resultado.credenciales?.correo).toBe('Rosa.Prueba@Correo.com');
    expect(resultado.credenciales).not.toHaveProperty('contrasenaTemporal');

    const contrasenaEsperada = `Colegio${new Date().getFullYear()}!`;
    expect(mailService.enviarCredencialesIniciales).toHaveBeenCalledWith(
      expect.objectContaining({
        destinatario: 'Rosa.Prueba@Correo.com',
        contrasenaTemporal: contrasenaEsperada,
      }),
    );

    const hash = tx.cuenta_usuario.create.mock.calls[0][0].data.contrasena_hash as string;
    expect(await bcrypt.compare(contrasenaEsperada, hash)).toBe(true);
  });

  it('no inventa el género ni las fechas: guarda lo recibido o lo deja vacío', async () => {
    const { servicio, tx } = crearServicio();

    await servicio.registrarEstudianteAdmin(datosCrear());

    const [estudiante, apoderado] = tx.persona.create.mock.calls.map((llamada) => llamada[0].data);
    expect(estudiante.genero).toBeNull();
    expect(estudiante.fecha_nacimiento).toEqual(new Date('2012-05-10'));
    expect(apoderado.genero).toBeUndefined();
    expect(apoderado.fecha_nacimiento).toEqual(new Date('1985-03-20'));
  });

  it('guarda el género cuando el formulario lo envía', async () => {
    const { servicio, tx } = crearServicio();

    await servicio.registrarEstudianteAdmin(datosCrear({ generoEstudiante: 'Femenino' }));

    expect(tx.persona.create.mock.calls[0][0].data.genero).toBe('Femenino');
  });

  it('usa el año escolar recibido y busca el rol Apoderado por su nombre', async () => {
    const { servicio, prisma, tx } = crearServicio();

    await servicio.registrarEstudianteAdmin(datosCrear());

    expect(prisma.anio_escolar.findUnique).toHaveBeenCalledWith({ where: { id: ANIO_ID } });
    expect(prisma.rol.findFirst).toHaveBeenCalledWith({ where: { nombre: 'Apoderado' } });
    expect(tx.cuenta_rol.create).toHaveBeenCalledWith({
      data: { cuenta_usuario_id: 'cuenta-1', rol_id: 'rol-apoderado' },
    });
    expect(tx.matricula.create.mock.calls[0][0].data).toMatchObject({
      anio_escolar_id: ANIO_ID,
      seccion_grado_anio_id: 'seccion-a',
      estado: 'PENDIENTE',
    });
    expect(tx.estudiante_apoderado.create.mock.calls[0][0].data.parentesco).toBe('MADRE');
  });

  it('con un apoderado existente lo vincula sin crear cuenta ni credenciales', async () => {
    const { servicio, tx } = crearServicio({ apoderadoExistente: { id: 'apoderado-existente' } });

    const resultado = await servicio.registrarEstudianteAdmin(
      datosCrear({ modoApoderado: 'EXISTENTE', apoderadoId: 'apoderado-existente' }),
    );

    expect(resultado.credenciales).toBeUndefined();
    expect(tx.cuenta_usuario.create).not.toHaveBeenCalled();
    expect(tx.persona.create).toHaveBeenCalledTimes(1);
    expect(tx.estudiante_apoderado.create.mock.calls[0][0].data.apoderado_id).toBe(
      'apoderado-existente',
    );
  });

  it('rechaza un apoderado existente que no está registrado', async () => {
    const { servicio } = crearServicio({ apoderadoExistente: null });

    await expect(
      servicio.registrarEstudianteAdmin(
        datosCrear({ modoApoderado: 'EXISTENTE', apoderadoId: 'no-existe' }),
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('rechaza un año escolar inexistente o cerrado', async () => {
    await expect(
      crearServicio({ anio: null }).servicio.registrarEstudianteAdmin(datosCrear()),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    await expect(
      crearServicio({
        anio: { id: ANIO_ID, anio: 2025, activo: 'CERRADO' },
      }).servicio.registrarEstudianteAdmin(datosCrear()),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('traduce un DNI o correo repetido a un conflicto', async () => {
    const { servicio, prisma } = crearServicio();
    prisma.$transaction.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );

    await expect(servicio.registrarEstudianteAdmin(datosCrear())).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});
