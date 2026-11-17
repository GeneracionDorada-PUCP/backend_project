import { describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PersonasService } from './personas.service.js';
import { PersonasController } from '../api/personas.controller.js';
import { UpdatePerfilDto } from '../api/dto/update-perfil.dto.js';
import { ROLES_KEY } from '../../../../common/decorators/roles.decorator.js';
import { Rol } from '../../../../common/constants/roles.constants.js';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { RepositorioDirectorioPersonasPrisma } from '../infraestructura/repositorio-directorio-personas.prisma.js';
import { RepositorioPerfilUsuarioPrisma } from '../infraestructura/repositorio-perfil-usuario.prisma.js';

describe('Personas — Consultar y modificar datos del perfil propio (TR-H14 y TR-H17)', () => {
  const CUENTA_ID = '11111111-1111-4111-8111-111111111111';
  const PERSONA_ID = '22222222-2222-4222-8222-222222222222';

  function crearCuentaMock(overrides?: Partial<Record<string, unknown>>) {
    return {
      id: CUENTA_ID,
      persona_id: PERSONA_ID,
      correo_acceso: 'carlos.ramirez@colegio.edu.pe',
      persona: {
        id: PERSONA_ID,
        nombres: 'Carlos Alberto',
        apellido_paterno: 'Ramírez',
        apellido_materno: 'Quispe',
        dni: '71234567',
        fecha_nacimiento: new Date('1988-05-14T00:00:00.000Z'),
        genero: 'Masculino',
        direccion: 'Av. Los Próceres 450, Surco',
        telefono: '987654321',
        correo: 'carlos.personal@correo.com',
        fecha_eliminacion: null,
      },
      cuenta_rol: [
        { rol: { nombre: 'Docente' } },
        { rol: { nombre: 'Tutor' } },
      ],
      ...overrides,
    };
  }

  function crearServicioMock() {
    const prismaMock = {
      cuenta_usuario: {
        findUnique: vi.fn(),
      },
      persona: {
        update: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
      },
    };
    const prisma = prismaMock as unknown as PrismaService;
    const service = new PersonasService(
      new RepositorioDirectorioPersonasPrisma(prisma),
      new RepositorioPerfilUsuarioPrisma(prisma),
    );
    return { service, prismaMock };
  }

  describe('TR-H14: obtenerMiPerfil', () => {
    it('retorna los datos de identidad, correo de acceso, roles y datos de contacto del usuario autenticado', async () => {
      const { service, prismaMock } = crearServicioMock();
      prismaMock.cuenta_usuario.findUnique.mockResolvedValueOnce(crearCuentaMock());

      const perfil = await service.obtenerMiPerfil(CUENTA_ID);

      expect(prismaMock.cuenta_usuario.findUnique).toHaveBeenCalledWith({
        where: { id: CUENTA_ID },
        include: {
          persona: true,
          cuenta_rol: { include: { rol: true } },
        },
      });
      expect(perfil).toEqual({
        id: CUENTA_ID,
        personaId: PERSONA_ID,
        nombres: 'Carlos Alberto',
        apellidoPaterno: 'Ramírez',
        apellidoMaterno: 'Quispe',
        dni: '71234567',
        fechaNacimiento: '1988-05-14',
        genero: 'Masculino',
        correoAcceso: 'carlos.ramirez@colegio.edu.pe',
        roles: ['Docente', 'Tutor'],
        telefono: '987654321',
        correo: 'carlos.personal@correo.com',
        direccion: 'Av. Los Próceres 450, Surco',
      });
    });

    it('lanza NotFoundException si la cuenta no existe o la persona está dada de baja', async () => {
      const { service, prismaMock } = crearServicioMock();
      prismaMock.cuenta_usuario.findUnique.mockResolvedValueOnce(null);

      await expect(service.obtenerMiPerfil(CUENTA_ID)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('TR-H17: actualizarMiPerfil', () => {
    it('actualiza únicamente teléfono, correo personal y dirección de la persona autenticada', async () => {
      const { service, prismaMock } = crearServicioMock();
      const cuentaInicial = crearCuentaMock();
      const cuentaActualizada = crearCuentaMock({
        persona: {
          ...cuentaInicial.persona,
          telefono: '999888777',
          correo: 'nuevo.contacto@correo.com',
          direccion: 'Jr. Las Magnolias 120',
        },
      });

      prismaMock.cuenta_usuario.findUnique
        .mockResolvedValueOnce({
          id: CUENTA_ID,
          persona_id: PERSONA_ID,
          persona: { id: PERSONA_ID, fecha_eliminacion: null },
        })
        .mockResolvedValueOnce(cuentaActualizada);
      prismaMock.persona.update.mockResolvedValueOnce({});

      const resultado = await service.actualizarMiPerfil(CUENTA_ID, {
        telefono: '999888777',
        correo: 'nuevo.contacto@correo.com',
        direccion: 'Jr. Las Magnolias 120',
      });

      expect(prismaMock.persona.update).toHaveBeenCalledWith({
        where: { id: PERSONA_ID },
        data: expect.objectContaining({
          telefono: '999888777',
          correo: 'nuevo.contacto@correo.com',
          direccion: 'Jr. Las Magnolias 120',
          fecha_modificacion: expect.any(Date),
        }),
      });
      expect(resultado.telefono).toBe('999888777');
      expect(resultado.correo).toBe('nuevo.contacto@correo.com');
      expect(resultado.direccion).toBe('Jr. Las Magnolias 120');
    });
  });

  describe('TR-H17: Validaciones de UpdatePerfilDto (bloqueo de identidad y validación de formatos)', () => {
    it('rechaza cualquier intento de inyectar cambios en nombres, dni, correoAcceso o roles', async () => {
      const dto = plainToInstance(UpdatePerfilDto, {
        nombres: 'Nombre Falso',
        dni: '00000000',
        correoAcceso: 'hacker@colegio.edu.pe',
        roles: ['Administrador'],
        telefono: '987654321',
      });

      const errores = await validate(dto, {
        whitelist: true,
        forbidNonWhitelisted: true,
      });

      const propiedadesRechazadas = errores.map((e) => e.property);
      expect(propiedadesRechazadas).toEqual(
        expect.arrayContaining(['nombres', 'dni', 'correoAcceso', 'roles']),
      );
    });

    it('rechaza formato inválido de correo de contacto y de teléfono', async () => {
      const dto = plainToInstance(UpdatePerfilDto, {
        telefono: 'abc-12',
        correo: 'correo-invalido',
      });

      const errores = await validate(dto, {
        whitelist: true,
        forbidNonWhitelisted: true,
      });

      const propiedadesConError = errores.map((e) => e.property);
      expect(propiedadesConError).toContain('telefono');
      expect(propiedadesConError).toContain('correo');
    });

    it('convierte cadenas vacías en null para permitir limpiar campos opcionales de contacto', async () => {
      const dto = plainToInstance(UpdatePerfilDto, {
        telefono: '   ',
        correo: '',
        direccion: '  Av. Siempre Viva 742  ',
      });

      const errores = await validate(dto, {
        whitelist: true,
        forbidNonWhitelisted: true,
      });

      expect(errores).toHaveLength(0);
      expect(dto.telefono).toBeNull();
      expect(dto.correo).toBeNull();
      expect(dto.direccion).toBe('Av. Siempre Viva 742');
    });
  });

  describe('Integridad de Roles en PersonasController', () => {
    it('mantiene protegidos listarPersonas y buscarPorDni con Director, Administrador, Docente y Tutor, y deja mi-perfil sin restricción de rol específico', () => {
      const rolesListar = Reflect.getMetadata(
        ROLES_KEY,
        PersonasController.prototype.listarPersonas,
      );
      const rolesBuscarDni = Reflect.getMetadata(
        ROLES_KEY,
        PersonasController.prototype.buscarPorDni,
      );
      const rolesObtenerPerfil = Reflect.getMetadata(
        ROLES_KEY,
        PersonasController.prototype.obtenerMiPerfil,
      );
      const rolesActualizarPerfil = Reflect.getMetadata(
        ROLES_KEY,
        PersonasController.prototype.actualizarMiPerfil,
      );

      expect(rolesListar).toEqual([
        Rol.DIRECTOR,
        Rol.ADMINISTRADOR,
        Rol.DOCENTE,
        Rol.TUTOR,
      ]);
      expect(rolesBuscarDni).toEqual([
        Rol.DIRECTOR,
        Rol.ADMINISTRADOR,
        Rol.DOCENTE,
        Rol.TUTOR,
      ]);
      expect(rolesObtenerPerfil).toBeUndefined();
      expect(rolesActualizarPerfil).toBeUndefined();
    });
  });
});

