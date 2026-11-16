import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { RepositorioVinculos } from '../dominio/puertos/repositorio-vinculos.js';
import type {
  ApoderadoCreado,
  ApoderadoNuevo,
  ApoderadoEncontrado,
  DatosEstudianteNuevo,
  DatosPersonaHija,
  EstudianteCreado,
  EstudianteEncontrado,
  EstudianteNuevo,
  Parentesco,
  ResultadoVinculacion,
  VinculoConEstudiante,
} from '../dominio/tipos/vinculos.types.js';

/** Máximo de resultados de una búsqueda; alcanza para elegir y no recorre toda la tabla. */
const MAXIMO_RESULTADOS = 8;

interface NombreDePersona {
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
}

/** Nombres y apellidos en una sola línea, sin huecos si falta el apellido materno. */
function nombreCompleto(persona: NombreDePersona): string {
  return [persona.nombres, persona.apellido_paterno, persona.apellido_materno]
    .filter((parte): parte is string => Boolean(parte))
    .join(' ');
}

/**
 * Cada palabra del criterio debe aparecer en el DNI, los nombres o algún apellido; así «marta quispe»
 * encuentra a Marta Quispe Rojas aunque los datos estén en columnas distintas.
 */
function filtroDePersona(criterio: string): Prisma.personaWhereInput {
  const palabras = criterio.split(/\s+/).filter(Boolean);
  return {
    fecha_eliminacion: null,
    AND: palabras.map((palabra) => ({
      OR: [
        { dni: { contains: palabra } },
        { nombres: { contains: palabra, mode: 'insensitive' } },
        { apellido_paterno: { contains: palabra, mode: 'insensitive' } },
        { apellido_materno: { contains: palabra, mode: 'insensitive' } },
      ],
    })),
  };
}

/** Datos de la fila de persona; lo opcional que no llega se guarda vacío en lugar de suponerlo. */
function datosDePersona(
  datos: DatosPersonaHija,
  correo: string | undefined,
): Prisma.personaUncheckedCreateInput {
  return {
    nombres: datos.nombres,
    apellido_paterno: datos.apellidoPaterno,
    apellido_materno: datos.apellidoMaterno ?? null,
    dni: datos.dni,
    fecha_nacimiento: datos.fechaNacimiento,
    genero: datos.genero ?? null,
    telefono: datos.telefono ?? null,
    correo: correo ?? null,
  };
}

/** Lo que la búsqueda de estudiantes lee: persona, matrícula más reciente y apoderado principal. */
const SELECCION_ESTUDIANTE_BUSCADO = {
  id: true,
  persona: {
    select: { nombres: true, apellido_paterno: true, apellido_materno: true, dni: true },
  },
  matricula: {
    select: { seccion_grado_anio: { select: { grado: { select: { nombre: true } } } } },
    orderBy: { anio_escolar: { anio: 'desc' } },
    take: 1,
  },
  estudiante_apoderado: {
    where: { es_principal: true },
    select: {
      apoderado: { select: { persona: { select: { nombres: true, apellido_paterno: true } } } },
    },
    take: 1,
  },
} as const satisfies Prisma.estudianteSelect;

function aEstudianteEncontrado(
  fila: Prisma.estudianteGetPayload<{ select: typeof SELECCION_ESTUDIANTE_BUSCADO }>,
): EstudianteEncontrado {
  const principal = fila.estudiante_apoderado[0]?.apoderado.persona;
  return {
    estudianteId: fila.id,
    nombreCompleto: nombreCompleto(fila.persona),
    dni: fila.persona.dni,
    gradoActual: fila.matricula[0]?.seccion_grado_anio?.grado.nombre ?? null,
    apoderadoPrincipal: principal ? `${principal.nombres} ${principal.apellido_paterno}` : null,
  };
}

/** Quita los repetidos conservando el orden. */
function sinRepetidos(valores: readonly string[]): string[] {
  return [...new Set(valores)];
}

/** Persona y estudiante (código `EST-{dni}`, sin cuenta ni matrícula); devuelve sus identificadores. */
async function crearEstudiante(
  tx: Prisma.TransactionClient,
  datos: EstudianteNuevo,
): Promise<{ personaId: string; estudianteId: string }> {
  const persona = await tx.persona.create({ data: datosDePersona(datos, datos.correo) });
  const estudiante = await tx.estudiante.create({
    data: { persona_id: persona.id, codigo_estudiante: `EST-${datos.dni}` },
  });
  return { personaId: persona.id, estudianteId: estudiante.id };
}

/** Persona (con el correo de acceso como correo) y perfil de un apoderado nuevo; su cuenta se genera luego. */
async function crearApoderado(
  tx: Prisma.TransactionClient,
  datos: ApoderadoNuevo,
): Promise<ApoderadoCreado> {
  const persona = await tx.persona.create({ data: datosDePersona(datos, datos.correoAcceso) });
  const perfil = await tx.apoderado.create({ data: { persona_id: persona.id } });
  return {
    apoderadoId: perfil.id,
    personaId: persona.id,
    correoAcceso: datos.correoAcceso,
    nombres: datos.nombres,
  };
}

/** Vínculo entre un estudiante y un apoderado con su parentesco y si es el principal. */
function enlazar(
  tx: Prisma.TransactionClient,
  estudianteId: string,
  apoderadoId: string,
  vinculo: { parentesco: Parentesco; esPrincipal: boolean },
): Promise<unknown> {
  return tx.estudiante_apoderado.create({
    data: {
      estudiante_id: estudianteId,
      apoderado_id: apoderadoId,
      parentesco: vinculo.parentesco,
      es_principal: vinculo.esPrincipal,
    },
  });
}

/**
 * Enlaza un estudiante al apoderado. Uno nuevo se crea y, al ser este su único apoderado, queda como
 * principal. A uno existente que se enlaza como principal se le baja antes el principal anterior, para
 * que siempre quede uno solo.
 */
async function enlazarEstudiante(
  tx: Prisma.TransactionClient,
  apoderadoId: string,
  vinculo: VinculoConEstudiante,
): Promise<void> {
  if (vinculo.nuevo) {
    const { estudianteId } = await crearEstudiante(tx, vinculo.nuevo);
    await enlazar(tx, estudianteId, apoderadoId, { ...vinculo, esPrincipal: true });
    return;
  }
  const estudianteId = vinculo.estudianteId as string;
  if (vinculo.esPrincipal) {
    await tx.estudiante_apoderado.updateMany({
      where: { estudiante_id: estudianteId, es_principal: true },
      data: { es_principal: false },
    });
  }
  await enlazar(tx, estudianteId, apoderadoId, vinculo);
}

/**
 * @description Adaptador Prisma del puerto de vínculos: lecturas de apoderados y estudiantes vigentes
 * y comprobaciones previas. Las escrituras atómicas están más abajo.
 */
@Injectable()
export class RepositorioVinculosPrisma extends RepositorioVinculos {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async buscarApoderados(criterio: string): Promise<ApoderadoEncontrado[]> {
    const filas = await this.prisma.apoderado.findMany({
      where: { fecha_eliminacion: null, persona: filtroDePersona(criterio) },
      select: {
        id: true,
        persona: {
          select: { nombres: true, apellido_paterno: true, apellido_materno: true, dni: true },
        },
        _count: { select: { estudiante_apoderado: true } },
      },
      orderBy: { persona: { apellido_paterno: 'asc' } },
      take: MAXIMO_RESULTADOS,
    });
    return filas.map((fila) => ({
      apoderadoId: fila.id,
      nombreCompleto: nombreCompleto(fila.persona),
      dni: fila.persona.dni,
      cantidadEstudiantes: fila._count.estudiante_apoderado,
    }));
  }

  async buscarEstudiantes(criterio: string): Promise<EstudianteEncontrado[]> {
    const filas = await this.prisma.estudiante.findMany({
      where: { fecha_eliminacion: null, persona: filtroDePersona(criterio) },
      select: SELECCION_ESTUDIANTE_BUSCADO,
      orderBy: { persona: { apellido_paterno: 'asc' } },
      take: MAXIMO_RESULTADOS,
    });
    return filas.map((fila) => aEstudianteEncontrado(fila));
  }

  async apoderadosVigentesExisten(ids: readonly string[]): Promise<boolean> {
    const unicos = sinRepetidos(ids);
    if (unicos.length === 0) {
      return true;
    }
    const cantidad = await this.prisma.apoderado.count({
      where: { id: { in: unicos }, fecha_eliminacion: null, persona: { fecha_eliminacion: null } },
    });
    return cantidad === unicos.length;
  }

  async estudiantesVigentesExisten(ids: readonly string[]): Promise<boolean> {
    const unicos = sinRepetidos(ids);
    if (unicos.length === 0) {
      return true;
    }
    const cantidad = await this.prisma.estudiante.count({
      where: { id: { in: unicos }, fecha_eliminacion: null, persona: { fecha_eliminacion: null } },
    });
    return cantidad === unicos.length;
  }

  async dnisEnUso(dnis: readonly string[]): Promise<string[]> {
    const filas = await this.prisma.persona.findMany({
      where: { dni: { in: sinRepetidos(dnis) }, fecha_eliminacion: null },
      select: { dni: true },
    });
    return filas.map((fila) => fila.dni);
  }

  async correosEnUso(correos: readonly string[]): Promise<string[]> {
    const lista = sinRepetidos(correos);
    const [cuentas, personas] = await Promise.all([
      this.prisma.cuenta_usuario.findMany({
        where: { correo_acceso: { in: lista } },
        select: { correo_acceso: true },
      }),
      this.prisma.persona.findMany({
        where: { correo: { in: lista }, fecha_eliminacion: null },
        select: { correo: true },
      }),
    ]);
    return [
      ...cuentas.map((cuenta) => cuenta.correo_acceso),
      ...personas.flatMap((persona) => (persona.correo ? [persona.correo] : [])),
    ];
  }

  async crearEstudianteConApoderados(datos: DatosEstudianteNuevo): Promise<EstudianteCreado> {
    return this.prisma.$transaction(async (tx) => {
      const { personaId, estudianteId } = await crearEstudiante(tx, datos.estudiante);
      const apoderadosNuevos: ApoderadoCreado[] = [];
      for (const vinculo of datos.apoderados) {
        let apoderadoId = vinculo.apoderadoId;
        if (vinculo.nuevo) {
          const creado = await crearApoderado(tx, vinculo.nuevo);
          apoderadoId = creado.apoderadoId;
          apoderadosNuevos.push(creado);
        }
        await enlazar(tx, estudianteId, apoderadoId as string, vinculo);
      }
      return { estudianteId, personaId, apoderadosNuevos };
    });
  }

  async vincularEstudiantes(
    personaIdApoderado: string,
    vinculos: readonly VinculoConEstudiante[],
  ): Promise<ResultadoVinculacion> {
    return this.prisma.$transaction(async (tx) => {
      const apoderado = await tx.apoderado.findFirst({
        where: { persona_id: personaIdApoderado, fecha_eliminacion: null },
        select: { id: true },
      });
      if (!apoderado) {
        throw new UnprocessableEntityException(
          'La persona no tiene un perfil de apoderado vigente',
        );
      }
      let estudiantesCreados = 0;
      for (const vinculo of vinculos) {
        await enlazarEstudiante(tx, apoderado.id, vinculo);
        estudiantesCreados += vinculo.nuevo ? 1 : 0;
      }
      return { estudiantesCreados, estudiantesVinculados: vinculos.length - estudiantesCreados };
    });
  }
}
