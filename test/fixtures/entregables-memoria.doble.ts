// Doble unitario: simula locks y rollback, NO demuestra aislamiento PostgreSQL.
import { vi } from 'vitest';
import type { PrismaService } from '../../src/prisma/prisma.service.js';
import { EntregablesService } from '../../src/modules/academico/entregables/aplicacion/entregables.service.js';
import type { DatosActualizacionEntregable } from '../../src/modules/academico/entregables/dominio/entregable.types.js';

export type RegistroPrueba = Record<string, unknown>;
export function escenarioEntregables(estado = 'BORRADOR') {
  const base = (id: string, padre: string | null = null, estadoNodo = estado): RegistroPrueba => ({
    id,
    titulo: 'Actividad',
    descripcion: 'Consigna',
    estado: estadoNodo,
    asignacion_curso_id: 'curso',
    periodo_academico_id: 'periodo',
    entregable_padre_id: padre,
    competencia_id: null,
    peso_componente: 7,
    fecha_limite: null,
    fecha_creacion: new Date(),
    fecha_modificacion: new Date(),
    fecha_eliminacion: null,
  });
  const registros = [base('nodo')];
  const periodo = {
    estado: 'ABIERTO',
    anio_escolar_id: 'anio',
    anio_escolar: { activo: 'ACTIVO' },
  };
  const asignacion = { horario: { seccion_grado_anio: { anio_escolar_id: 'anio' } } };
  const coincide = (r: RegistroPrueba, where: RegistroPrueba) =>
    Object.entries(where).every(([campo, valor]) => {
      if (valor && typeof valor === 'object') {
        if ('in' in valor) {
          return (valor.in as unknown[]).includes(r[campo]);
        }
        if ('not' in valor) {
          return r[campo] !== (valor as { not: unknown }).not;
        }
      }
      return r[campo] === valor;
    });
  const modelo = (datos: () => RegistroPrueba[]) => ({
    findFirst: vi.fn(async ({ where }: { where: RegistroPrueba }) => {
      const r = datos().find((e) => coincide(e, where));
      return r ? { ...r } : null;
    }),
    findMany: vi.fn(async ({ where }: { where: RegistroPrueba }) =>
      datos()
        .filter((e) => coincide(e, where))
        .map((r) => ({ ...r })),
    ),
    count: vi.fn(
      async ({ where }: { where: RegistroPrueba }) =>
        datos().filter((e) => coincide(e, where)).length,
    ),
    update: vi.fn(async ({ where, data }: { where: RegistroPrueba; data: RegistroPrueba }) => {
      const r = datos().find((e) => e.id === where.id)!;
      for (const [campo, valor] of Object.entries(data)) {
        const relaciones: Record<string, string> = {
          entregable: 'entregable_padre_id',
          competencia: 'competencia_id',
          asignacion_curso: 'asignacion_curso_id',
          periodo_academico: 'periodo_academico_id',
        };
        if (relaciones[campo]) {
          r[relaciones[campo]] = (valor as { connect?: { id: string } }).connect?.id ?? null;
        } else {
          r[campo] = valor;
        }
      }
      return { ...r };
    }),
    create: vi.fn(async ({ data }: { data: RegistroPrueba }) => {
      const r = { ...base(`nuevo-${datos().length}`), ...data };
      // Prisma aplica null a relaciones opcionales omitidas.
      r.entregable_padre_id ??= null;
      r.competencia_id ??= null;
      datos().push(r);
      return { ...r };
    }),
  });
  const locks = new Map<string, Promise<void>>();
  const consultas: { sql: string; valores: unknown[] }[] = [];
  const escrituras: RegistroPrueba[] = [];
  const control: { fallarEscritura: number; alAdquirirBloqueo?: () => Promise<void> } = {
    fallarEscritura: 0,
  };
  const prisma = {
    cuenta_usuario: {
      findUnique: vi.fn(async () => ({ persona: { docente: { id: 'docente' } } })),
    },
    asignacion_curso: {
      findFirst: vi.fn(
        async (_consulta: { where: { id: string } }) => asignacion as typeof asignacion | null,
      ),
      findUnique: vi.fn(async () => asignacion),
    },
    periodo_academico: { findUnique: vi.fn(async () => periodo) },
    estado_asignacion_periodo: {
      findUnique: vi.fn(async () => null),
    },
    competencia: { findFirst: vi.fn(async () => ({ id: 'competencia' })) },
    evidencia: { count: vi.fn(async () => 0) },
    entregable_competencia: { findMany: vi.fn(async () => []) },
    entregable: modelo(() => registros),
    $transaction: vi.fn(
      async (operacion: (tx: unknown) => Promise<unknown>, _opciones?: unknown) => {
        let copia: RegistroPrueba[] | undefined;
        const datos = () => (copia ??= registros.map((r) => ({ ...r })));
        const liberar: (() => void)[] = [];
        const txModelo = modelo(datos);
        const actualizar = txModelo.update.getMockImplementation()!;
        txModelo.update.mockImplementation(async (args) => {
          escrituras.push(args.data);
          if (control.fallarEscritura && escrituras.length === control.fallarEscritura) {
            throw new Error('Fallo simulado de persistencia');
          }
          return actualizar(args);
        });
        const tx = {
          ...prisma,
          entregable: txModelo,
          $executeRaw: async (
            entrada: TemplateStringsArray | { strings: string[]; values: unknown[] },
            ...valores: unknown[]
          ) => {
            const sql = Array.isArray(entrada)
              ? entrada.join('?')
              : (entrada as { strings: string[] }).strings.join('?');
            const valoresSql = Array.isArray(entrada)
              ? valores
              : (entrada as { values: unknown[] }).values;
            consultas.push({ sql, valores: valoresSql });
            if (sql.includes('pg_advisory_xact_lock')) {
              const clave = String(valoresSql[1]);
              const anterior = locks.get(clave) ?? Promise.resolve();
              let soltar!: () => void;
              const siguiente = new Promise<void>((r) => {
                soltar = r;
              });
              locks.set(clave, siguiente);
              await anterior;
              liberar.push(soltar);
              await control.alAdquirirBloqueo?.();
            }
            return 1;
          },
        };
        try {
          const resultado = await operacion(tx);
          if (copia) {
            registros.splice(0, registros.length, ...copia);
          }
          return resultado;
        } finally {
          liberar.reverse().forEach((r) => r());
        }
      },
    ),
  };
  const servicio = new EntregablesService(prisma as unknown as PrismaService);
  const publicar = (datos: DatosActualizacionEntregable = {}) =>
    servicio.update('nodo', { estado: 'HABILITADO', ...datos }, 'cuenta', ['Docente']);
  const crearHijo = (padre = 'nodo') =>
    servicio.create(
      {
        titulo: 'Hijo',
        descripcion: 'Consigna',
        pesoComponente: 7,
        asignacionCursoId: 'curso',
        periodoAcademicoId: 'periodo',
        entregablePadreId: padre,
      },
      'cuenta',
      ['Docente'],
    );
  const reponderar = (items = [{ id: 'nodo', pesoComponente: 13 }]) =>
    servicio.reponderar(
      { asignacionCursoId: 'curso', periodoAcademicoId: 'periodo', items },
      'cuenta',
      ['Docente'],
    );
  return {
    servicio,
    prisma,
    registros,
    periodo,
    asignacion,
    base,
    publicar,
    crearHijo,
    reponderar,
    consultas,
    escrituras,
    control,
  };
}
