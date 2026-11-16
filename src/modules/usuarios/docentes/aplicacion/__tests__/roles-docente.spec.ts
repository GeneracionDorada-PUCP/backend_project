import { describe, expect, it, vi } from 'vitest';
import type { LoggerService } from '../../../../../common/logger/logger.service.js';
import type { PrismaService } from '../../../../../prisma/prisma.service.js';
import { DocenteEntity } from '../../dominio/docente.entity.js';
import { DocentesService } from '../docentes.service.js';

/** Registro de docente tal como lo devuelve Prisma, con o sin cuenta de usuario */
function docentePrisma(cuenta: { cuenta_rol: { rol: { nombre: string } }[] } | null): object {
  return {
    id: 'docente-1',
    codigo_docente: 'DOC-001',
    fecha_ingreso: new Date('2020-03-01'),
    activo: true,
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
  const servicio = new DocentesService(
    prisma as unknown as PrismaService,
    { warn: vi.fn(), log: vi.fn() } as unknown as LoggerService,
  );
  return { servicio, prisma };
}

const CUENTA_CON_ROLES = {
  cuenta_rol: [{ rol: { nombre: 'Docente' } }, { rol: { nombre: 'Tutor' } }],
};

describe('DocentesService: roles de la cuenta del docente', () => {
  it('CA-01: findAll expone los nombres de rol de la cuenta y los pide a Prisma', async () => {
    const { servicio, prisma } = crearServicio([docentePrisma(CUENTA_CON_ROLES)]);

    const [docente] = await servicio.findAll();

    expect(docente.roles).toEqual(['Docente', 'Tutor']);
    const incluir = prisma.docente.findMany.mock.calls[0][0].include;
    // Solo los nombres de rol: nunca la fila completa de la cuenta (contraseña incluida)
    expect(incluir.persona.include.cuenta_usuario).toEqual({
      select: { cuenta_rol: { select: { rol: { select: { nombre: true } } } } },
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

  it('CA-01: un registro sin la cuenta cargada no lleva la propiedad roles', () => {
    const registro = docentePrisma(null) as Parameters<typeof DocenteEntity.fromPrisma>[0];
    delete registro.persona.cuenta_usuario;

    const docente = DocenteEntity.fromPrisma(registro);

    // Forma que llega al cliente: sin la propiedad, no «roles: []»
    expect(docente.roles).toBeUndefined();
    expect(JSON.parse(JSON.stringify(docente))).not.toHaveProperty('roles');
  });
});
