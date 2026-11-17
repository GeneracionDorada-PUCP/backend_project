import { describe, expect, it, vi } from 'vitest';
import type { LoggerService } from '../../../../../common/logger/logger.service.js';
import type { PrismaService } from '../../../../../prisma/prisma.service.js';
import { DocenteEntity } from '../../dominio/docente.entity.js';
import { DocentesService } from '../docentes.service.js';
import { crearServiciosDocentes } from './servicios-docentes.js';

/** Registro de docente tal como lo devuelve Prisma, con o sin cuenta de usuario */
function docentePrisma(
  cuenta: { estado: string; cuenta_rol: { rol: { nombre: string } }[] } | null,
  activo = true,
): object {
  return {
    id: 'docente-1',
    codigo_docente: 'DOC-001',
    fecha_ingreso: new Date('2020-03-01'),
    activo,
    persona: {
      id: 'persona-1',
      nombres: 'Juan',
      apellido_paterno: 'Perez',
      apellido_materno: 'Lopez',
      dni: '12345678',
      cuenta_usuario: cuenta,
    },
    docente_componente: [],
  };
}

function crearServicio(registros: object[]) {
  const prisma = {
    docente: {
      findMany: vi.fn().mockResolvedValue(registros),
      findUnique: vi.fn().mockResolvedValue(registros[0]),
    },
  };
  const servicio = crearServiciosDocentes(prisma, {
    warn: vi.fn(),
    log: vi.fn(),
  } as unknown as LoggerService).servicio;
  return { servicio, prisma };
}

const CUENTA_CON_ROLES = {
  estado: 'ACTIVA',
  cuenta_rol: [{ rol: { nombre: 'Docente' } }, { rol: { nombre: 'Tutor' } }],
};

describe('DocentesService: roles de la cuenta del docente', () => {
  it('CA-01: findAll expone los nombres de rol de la cuenta y los pide a Prisma', async () => {
    const { servicio, prisma } = crearServicio([docentePrisma(CUENTA_CON_ROLES)]);

    const [docente] = await servicio.findAll();

    expect(docente.roles).toEqual(['Docente', 'Tutor']);
    const incluir = prisma.docente.findMany.mock.calls[0][0].include;
    // Solo el estado y los nombres de rol: nunca la fila completa de la cuenta (contraseña incluida)
    expect(incluir.persona.include.cuenta_usuario).toEqual({
      select: { estado: true, cuenta_rol: { select: { rol: { select: { nombre: true } } } } },
    });
  });

  it('CA-01: findOne expone los nombres de rol de la cuenta', async () => {
    const { servicio } = crearServicio([docentePrisma(CUENTA_CON_ROLES)]);

    const docente = await servicio.findOne('docente-1');

    expect(docente.roles).toEqual(['Docente', 'Tutor']);
  });

  it('CA-01: un docente sin cuenta devuelve roles vacío', async () => {
    const { servicio } = crearServicio([docentePrisma(null)]);

    const docente = await servicio.findOne('docente-1');

    expect(docente.roles).toEqual([]);
  });

  it('CA-68: findAll y findOne exponen el estado calculado del docente', async () => {
    const bloqueada = { ...CUENTA_CON_ROLES, estado: 'BLOQUEADA' };
    const { servicio } = crearServicio([docentePrisma(bloqueada)]);

    const [enLista] = await servicio.findAll();
    const detalle = await servicio.findOne('docente-1');

    expect(enLista.estado).toBe('BLOQUEADO');
    expect(detalle.estado).toBe('BLOQUEADO');
  });

  it('CA-68: un docente con el perfil inactivo y la cuenta activa se muestra Inactivo', async () => {
    const { servicio } = crearServicio([docentePrisma(CUENTA_CON_ROLES, false)]);

    const docente = await servicio.findOne('docente-1');

    expect(docente.estado).toBe('INACTIVO');
  });

  it('CA-68: un docente con el perfil inactivo y la cuenta bloqueada se muestra Bloqueado', async () => {
    const bloqueada = { ...CUENTA_CON_ROLES, estado: 'BLOQUEADA' };
    const { servicio } = crearServicio([docentePrisma(bloqueada, false)]);

    const docente = await servicio.findOne('docente-1');

    expect(docente.estado).toBe('BLOQUEADO');
  });

  it('CA-68: un docente sin cuenta toma el estado de su perfil', async () => {
    const { servicio } = crearServicio([docentePrisma(null)]);

    const docente = await servicio.findOne('docente-1');

    expect(docente.estado).toBe('ACTIVO');
  });

  it('CA-68: un registro sin la cuenta cargada no lleva la propiedad estado', () => {
    const registro = docentePrisma(null) as Parameters<typeof DocenteEntity.fromPrisma>[0];
    delete registro.persona.cuenta_usuario;

    const docente = DocenteEntity.fromPrisma(registro);

    expect(JSON.parse(JSON.stringify(docente))).not.toHaveProperty('estado');
  });

  it('CA-01: un registro sin la cuenta cargada no lleva la propiedad roles', () => {
    const registro = docentePrisma(null) as Parameters<typeof DocenteEntity.fromPrisma>[0];
    delete registro.persona.cuenta_usuario;

    const docente = DocenteEntity.fromPrisma(registro);

    // Forma que llega al cliente: sin la propiedad, no «roles: []»
    expect(docente.roles).toBeUndefined();
    expect(JSON.parse(JSON.stringify(docente))).not.toHaveProperty('roles');
  });
});
