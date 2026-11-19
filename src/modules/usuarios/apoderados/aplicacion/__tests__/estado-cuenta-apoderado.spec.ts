/**
 * @description Pruebas del estado de la cuenta de acceso en las lecturas de apoderados: la lista y el detalle
 * lo exponen, sin traer del resto de la cuenta nada sensible como la contraseña.
 */
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../../prisma/prisma.service.js';
import { ApoderadoEntity } from '../../dominio/apoderado.entity.js';
import { RepositorioApoderadosPrisma } from '../../infraestructura/repositorio-apoderados.prisma.js';
import { ApoderadosService } from '../apoderados.service.js';

/** Registro de apoderado tal como lo devuelve Prisma, con o sin cuenta de usuario. */
function apoderadoPrisma(cuenta: { estado: string } | null | undefined): object {
  return {
    id: 'apo-1',
    fecha_creacion: new Date('2026-01-01'),
    fecha_modificacion: new Date('2026-01-01'),
    fecha_eliminacion: null,
    persona: {
      id: 'persona-1',
      nombres: 'Roberto',
      apellido_paterno: 'Ramos',
      apellido_materno: null,
      dni: '11223344',
      ...(cuenta === undefined ? {} : { cuenta_usuario: cuenta }),
    },
    estudiante_apoderado: [],
  };
}

function crearServicio(registros: object[]) {
  const prisma = {
    apoderado: {
      findMany: vi.fn().mockResolvedValue(registros),
      findUnique: vi.fn().mockResolvedValue(registros[0]),
    },
  };
  const repositorio = new RepositorioApoderadosPrisma(prisma as unknown as PrismaService);
  return { servicio: new ApoderadosService(repositorio), prisma };
}

describe('ApoderadosService: estado de la cuenta del apoderado', () => {
  it('CA-68: findAll expone el estado de la cuenta y pide a Prisma solo ese dato de la cuenta', async () => {
    const { servicio, prisma } = crearServicio([apoderadoPrisma({ estado: 'BLOQUEADA' })]);

    const [apoderado] = await servicio.findAll();

    expect(apoderado.estado).toBe('BLOQUEADO');
    const incluir = prisma.apoderado.findMany.mock.calls[0][0].include;
    // Solo el estado: nunca la fila completa de la cuenta (contraseña incluida)
    expect(incluir.persona.include.cuenta_usuario).toEqual({ select: { estado: true } });
  });

  it('CA-68: findOne expone el estado de la cuenta', async () => {
    const { servicio } = crearServicio([apoderadoPrisma({ estado: 'PENDIENTE' })]);

    const apoderado = await servicio.findOne('apo-1');

    expect(apoderado.estado).toBe('PENDIENTE');
  });

  it('CA-68: un apoderado sin cuenta devuelve estado nulo', async () => {
    const { servicio } = crearServicio([apoderadoPrisma(null)]);

    const apoderado = await servicio.findOne('apo-1');

    expect(apoderado.estado).toBeNull();
  });

  it('CA-68: un registro sin la cuenta cargada no lleva la propiedad estado', () => {
    const registro = apoderadoPrisma(undefined) as Parameters<typeof ApoderadoEntity.fromPrisma>[0];

    const apoderado = ApoderadoEntity.fromPrisma(registro);

    expect(JSON.parse(JSON.stringify(apoderado))).not.toHaveProperty('estado');
  });
});
