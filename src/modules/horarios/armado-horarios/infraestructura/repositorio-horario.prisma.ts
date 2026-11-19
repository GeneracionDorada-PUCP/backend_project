import { ConflictException, Injectable } from '@nestjs/common';
import { dia_semana, estado_horario, Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type { AsignacionCursoEntity } from '../dominio/modelo/asignacion-curso.entity.js';
import type { BloqueHorarioEntity } from '../dominio/modelo/bloque-horario.entity.js';
import { claveCelda } from '../dominio/modelo/bloque-horario.entity.js';
import { EstadoHorario } from '../dominio/modelo/estado-horario.js';
import { HorarioEntity } from '../dominio/modelo/horario.entity.js';
import { RepositorioHorario } from '../dominio/puertos/repositorio-horario.js';
import type { Cruce } from '../dominio/tipos/horario.types.js';
import { aDiaSemana, aHorario, INCLUDE_HORARIO, type HorarioConRelaciones } from './mapeadores.js';
import { TipoCruce } from '../dominio/modelo/tipo-cruce.js';

/** Claves del bloqueo de aviso (advisory lock) de PostgreSQL, separadas por tipo de recurso. */
const CLAVE_BLOQUEO_HORARIO = 7001;
const CLAVE_BLOQUEO_DOCENTE = 7002;
const CLAVE_BLOQUEO_ESPACIO = 7003;

const INCLUDE_ESCRITURA = {
  ...INCLUDE_HORARIO,
  seccion_grado_anio: { select: { anio_escolar_id: true, espacio_id: true } },
} satisfies Prisma.horarioInclude;

type HorarioParaEscribir = Prisma.horarioGetPayload<{ include: typeof INCLUDE_ESCRITURA }>;
type AsignacionPrevia = HorarioConRelaciones['asignacion_curso'][number];

interface CambioAsignacion {
  asignacion: AsignacionCursoEntity;
  previa: AsignacionPrevia | undefined;
  docenteCambio: boolean;
  bloquesACrear: BloqueHorarioEntity[];
  idsBloquesABorrar: string[];
  /** Bloques que siguen en la misma celda pero cambiaron de espacio propio. */
  bloquesConOtroEspacio: Array<{
    id: string;
    espacioId: string | null;
    bloque: BloqueHorarioEntity;
  }>;
}

/**
 * @description Guarda y lee el horario de una sección con Prisma. Al guardar, en una sola
 * transacción: toma un bloqueo del horario y de cada docente implicado, comprueba que nadie más
 * lo haya modificado, vuelve a verificar los cruces de docente contra la base y aplica solo las
 * diferencias (bloques nuevos y borrados, docente, estado).
 */
@Injectable()
export class RepositorioHorarioPrisma implements RepositorioHorario {
  constructor(private readonly prisma: PrismaService) {}

  async buscarPorSeccion(seccionId: string): Promise<HorarioEntity | null> {
    const registro = await this.prisma.horario.findUnique({
      where: { seccion_grado_anio_id: seccionId },
      include: INCLUDE_HORARIO,
    });
    return registro ? aHorario(registro) : null;
  }

  async crear(seccionId: string): Promise<HorarioEntity> {
    try {
      const registro = await this.prisma.horario.create({
        data: { seccion_grado_anio_id: seccionId },
        include: INCLUDE_HORARIO,
      });
      return aHorario(registro);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('La sección ya tiene un horario');
      }
      throw error;
    }
  }

  async estadosPorSecciones(
    seccionIds: readonly string[],
  ): Promise<ReadonlyMap<string, EstadoHorario>> {
    const registros = await this.prisma.horario.findMany({
      where: { seccion_grado_anio_id: { in: [...seccionIds] } },
      select: { seccion_grado_anio_id: true, estado: true },
    });
    return new Map(
      registros.map((registro) => [registro.seccion_grado_anio_id, EstadoHorario[registro.estado]]),
    );
  }

  async guardar(horario: HorarioEntity): Promise<void> {
    const horarioId = horario.id;
    if (!horarioId) {
      throw new Error('El horario debe existir en la base antes de guardarlo');
    }

    await this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, CLAVE_BLOQUEO_HORARIO, horarioId);

      const actual = await tx.horario.findUnique({
        where: { id: horarioId },
        include: INCLUDE_ESCRITURA,
      });
      this.exigirSinModificacionesAjenas(horario, actual);

      const cambios = this.calcularCambios(horario, actual);
      await this.bloquearDocentes(tx, cambios);
      await this.verificarCrucesDocente(
        tx,
        horarioId,
        actual.seccion_grado_anio.anio_escolar_id,
        cambios,
      );
      await this.protegerEspacios(tx, horarioId, actual, cambios);
      await this.aplicarCambios(tx, horarioId, cambios);
      await this.actualizarCabecera(tx, horarioId, horario);
    });
  }

  /** Estado y datos de aprobación del horario, que viajan con la entidad. */
  private async actualizarCabecera(
    tx: Prisma.TransactionClient,
    horarioId: string,
    horario: HorarioEntity,
  ): Promise<void> {
    await tx.horario.update({
      where: { id: horarioId },
      data: {
        estado: estado_horario[horario.estado],
        aprobado_por_id: horario.aprobadoPorId,
        fecha_publicacion: horario.fechaAprobacion,
        fecha_modificacion: new Date(),
      },
    });
  }

  private async bloquear(
    tx: Prisma.TransactionClient,
    tipo: number,
    identificador: string,
  ): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${tipo}::int, hashtext(${identificador}))`;
  }

  private exigirSinModificacionesAjenas(
    horario: HorarioEntity,
    actual: HorarioParaEscribir | null,
  ): asserts actual is HorarioParaEscribir {
    if (!actual) {
      throw new ConflictException('El horario ya no existe');
    }
    if (horario.version && actual.fecha_modificacion.toISOString() !== horario.version) {
      throw new ConflictException({
        message: 'El horario fue modificado por otra persona; recargue la pantalla',
        codigo: 'HORARIO_MODIFICADO',
      });
    }
  }

  private calcularCambios(horario: HorarioEntity, actual: HorarioParaEscribir): CambioAsignacion[] {
    const previas = new Map(actual.asignacion_curso.map((a) => [a.componente_curricular_id, a]));

    return horario.asignaciones.map((asignacion) => {
      const previa = previas.get(asignacion.componenteId);
      const enBase = previa?.bloque_horario ?? [];
      const clavesEnBase = new Set(
        enBase.map((bloque) => claveCelda(aDiaSemana(bloque.dia_semana), bloque.franja_horaria_id)),
      );
      const clavesEnDominio = new Set(asignacion.bloques.map((bloque) => bloque.clave));
      const espacioEnBase = new Map(
        enBase.map((bloque) => [
          claveCelda(aDiaSemana(bloque.dia_semana), bloque.franja_horaria_id),
          { id: bloque.id, espacioId: bloque.espacio_id ?? null },
        ]),
      );

      return {
        asignacion,
        previa,
        docenteCambio: previa !== undefined && previa.docente_id !== asignacion.docenteId,
        bloquesACrear: asignacion.bloques.filter((bloque) => !clavesEnBase.has(bloque.clave)),
        bloquesConOtroEspacio: asignacion.bloques.flatMap((bloque) => {
          const enBaseDeLaCelda = espacioEnBase.get(bloque.clave);
          return enBaseDeLaCelda && enBaseDeLaCelda.espacioId !== bloque.espacioId
            ? [{ id: enBaseDeLaCelda.id, espacioId: bloque.espacioId, bloque }]
            : [];
        }),
        idsBloquesABorrar: enBase
          .filter(
            (bloque) =>
              !clavesEnDominio.has(
                claveCelda(aDiaSemana(bloque.dia_semana), bloque.franja_horaria_id),
              ),
          )
          .map((bloque) => bloque.id),
      };
    });
  }

  private bloquesAVerificar(cambio: CambioAsignacion): readonly BloqueHorarioEntity[] {
    return cambio.docenteCambio ? cambio.asignacion.bloques : cambio.bloquesACrear;
  }

  private async bloquearDocentes(
    tx: Prisma.TransactionClient,
    cambios: readonly CambioAsignacion[],
  ): Promise<void> {
    const docenteIds = [
      ...new Set(
        cambios
          .filter((cambio) => this.bloquesAVerificar(cambio).length > 0)
          .map((cambio) => cambio.asignacion.docenteId),
      ),
    ].sort();

    for (const docenteId of docenteIds) {
      await this.bloquear(tx, CLAVE_BLOQUEO_DOCENTE, docenteId);
    }
  }

  /**
   * Última defensa contra los cruces de docente: con los bloqueos tomados, consulta la base por si
   * otra sección ocupó esas franjas después de que se leyó la ocupación.
   */
  private async verificarCrucesDocente(
    tx: Prisma.TransactionClient,
    horarioId: string,
    anioEscolarId: string,
    cambios: readonly CambioAsignacion[],
  ): Promise<void> {
    const cruces: Cruce[] = [];

    for (const cambio of cambios) {
      cruces.push(...(await this.crucesDeCambio(tx, horarioId, anioEscolarId, cambio)));
    }

    if (cruces.length > 0) {
      throw new ConflictException({
        message: 'El docente ya está ocupado en otra sección en esas franjas',
        codigo: 'CRUCE',
        detalle: cruces,
      });
    }
  }

  /** Franjas que el docente de este cambio ya ocupa en otras secciones del año. */
  private async crucesDeCambio(
    tx: Prisma.TransactionClient,
    horarioId: string,
    anioEscolarId: string,
    cambio: CambioAsignacion,
  ): Promise<Cruce[]> {
    const bloques = this.bloquesAVerificar(cambio);
    if (bloques.length === 0) {
      return [];
    }

    const choques = await tx.bloque_horario.findMany({
      where: filtroDeChoques(bloques, cambio.asignacion.docenteId, horarioId, anioEscolarId),
      select: SELECCION_CHOQUE,
    });

    return choques.map((choque) => ({
      tipo: TipoCruce.DOCENTE,
      dia: aDiaSemana(choque.dia_semana),
      franjaId: choque.franja_horaria_id,
      seccionId: choque.asignacion_curso.horario.seccion_grado_anio_id,
    }));
  }

  /** Toma el bloqueo de cada espacio que se va a ocupar y revisa que nadie más lo tenga en esas celdas. */
  private async protegerEspacios(
    tx: Prisma.TransactionClient,
    horarioId: string,
    actual: HorarioParaEscribir,
    cambios: readonly CambioAsignacion[],
  ): Promise<void> {
    const { espacio_id: aulaBaseId, anio_escolar_id: anioEscolarId } = actual.seccion_grado_anio;
    const celdasPorEspacio = this.celdasPorEspacio(aulaBaseId, cambios);
    await this.bloquearEspacios(tx, [...celdasPorEspacio.keys()]);
    await this.verificarCrucesEspacio(tx, horarioId, anioEscolarId, celdasPorEspacio);
  }

  /**
   * Celdas que se escriben (clases nuevas y cambios de espacio) agrupadas por el espacio que ocuparán: el
   * propio o, si no lo tienen, el aula base de la sección. Las que no ocupan ningún espacio no cuentan.
   */
  private celdasPorEspacio(
    aulaBaseId: string | null,
    cambios: readonly CambioAsignacion[],
  ): Map<string, BloqueHorarioEntity[]> {
    const celdas = new Map<string, BloqueHorarioEntity[]>();
    for (const cambio of cambios) {
      const escritos = [
        ...cambio.bloquesACrear,
        ...cambio.bloquesConOtroEspacio.map((c) => c.bloque),
      ];
      for (const bloque of escritos) {
        const espacioId = bloque.espacioId ?? aulaBaseId;
        if (espacioId) {
          celdas.set(espacioId, [...(celdas.get(espacioId) ?? []), bloque]);
        }
      }
    }
    return celdas;
  }

  /** Bloqueo por espacio, en orden, para que dos guardados a la vez no se crucen sin verse. */
  private async bloquearEspacios(
    tx: Prisma.TransactionClient,
    espacioIds: readonly string[],
  ): Promise<void> {
    for (const espacioId of [...espacioIds].sort()) {
      await this.bloquear(tx, CLAVE_BLOQUEO_ESPACIO, espacioId);
    }
  }

  /**
   * Última defensa contra los choques de espacio, con los bloqueos tomados. El índice único de la base solo
   * cubre dos clases con el mismo espacio propio; no ve una clase que hereda el aula base de su sección.
   */
  private async verificarCrucesEspacio(
    tx: Prisma.TransactionClient,
    horarioId: string,
    anioEscolarId: string,
    celdasPorEspacio: ReadonlyMap<string, readonly BloqueHorarioEntity[]>,
  ): Promise<void> {
    const cruces: Cruce[] = [];
    for (const [espacioId, bloques] of celdasPorEspacio) {
      const choques = await tx.bloque_horario.findMany({
        where: filtroDeChoquesDeEspacio(bloques, espacioId, horarioId, anioEscolarId),
        select: SELECCION_CHOQUE,
      });
      cruces.push(
        ...choques.map((choque) => ({
          tipo: TipoCruce.ESPACIO,
          dia: aDiaSemana(choque.dia_semana),
          franjaId: choque.franja_horaria_id,
          seccionId: choque.asignacion_curso.horario.seccion_grado_anio_id,
          espacioId,
        })),
      );
    }
    if (cruces.length > 0) {
      throw new ConflictException({
        message: 'El espacio ya está ocupado por otra sección en alguna de las franjas',
        codigo: 'CRUCE',
        detalle: cruces,
      });
    }
  }

  private async aplicarCambios(
    tx: Prisma.TransactionClient,
    horarioId: string,
    cambios: readonly CambioAsignacion[],
  ): Promise<void> {
    for (const cambio of cambios) {
      if (cambio.asignacion.bloques.length === 0) {
        await this.quitarAsignacionSinClases(tx, cambio);
        continue;
      }

      const asignacionId = await this.asegurarAsignacion(tx, horarioId, cambio);

      if (cambio.idsBloquesABorrar.length > 0) {
        await tx.bloque_horario.deleteMany({ where: { id: { in: cambio.idsBloquesABorrar } } });
      }
      await this.actualizarEspacios(tx, cambio);
      if (cambio.bloquesACrear.length > 0) {
        await this.crearBloques(tx, horarioId, asignacionId, cambio.bloquesACrear);
      }
    }
  }

  /**
   * Un curso que se quedó sin clases deja de estar asignado al docente: se borra su fila para que
   * no siga apareciendo en sus cursos (Académico los lista desde `asignacion_curso`). Si el docente
   * ya registró entregables en ese curso, la fila se conserva: la base no permite borrarla y el
   * docente no debe perder de vista lo que ya calificó. La fila se bloquea antes de revisar para
   * que no se registre un entregable entre la revisión y el borrado.
   */
  private async quitarAsignacionSinClases(
    tx: Prisma.TransactionClient,
    cambio: CambioAsignacion,
  ): Promise<void> {
    if (!cambio.previa) {
      return;
    }
    const asignacionId = cambio.previa.id;

    await tx.$executeRaw`SELECT id FROM asignacion_curso WHERE id = ${asignacionId}::uuid FOR UPDATE`;
    const entregables = await tx.entregable.count({ where: { asignacion_curso_id: asignacionId } });

    if (entregables > 0) {
      if (cambio.idsBloquesABorrar.length > 0) {
        await tx.bloque_horario.deleteMany({ where: { id: { in: cambio.idsBloquesABorrar } } });
      }
      if (cambio.docenteCambio) {
        await tx.asignacion_curso.update({
          where: { id: asignacionId },
          data: { docente_id: cambio.asignacion.docenteId },
        });
      }
      return;
    }

    // Los bloques que queden se borran en cascada con la asignación
    await tx.asignacion_curso.delete({ where: { id: asignacionId } });
  }

  /** Cambia el espacio propio de los bloques que siguen en su celda; la base impide un espacio repetido. */
  private async actualizarEspacios(
    tx: Prisma.TransactionClient,
    cambio: CambioAsignacion,
  ): Promise<void> {
    try {
      for (const bloque of cambio.bloquesConOtroEspacio) {
        await tx.bloque_horario.update({
          where: { id: bloque.id },
          data: { espacio_id: bloque.espacioId },
        });
      }
    } catch (error) {
      throw conflictoDeBloques(error, cambio.asignacion.bloques);
    }
  }

  /**
   * Inserta los bloques nuevos. La base impide que dos clases ocupen la misma celda de un horario
   * (UNIQUE por horario, día y franja): si alguien llegó a ocuparla por fuera de este repositorio,
   * se responde como un cruce de sección en vez de un error interno. Si una franja dejó de existir
   * porque la jornada se acortó mientras tanto, la clave foránea lo impide y se avisa en vez de
   * fallar con un error interno.
   */
  private async crearBloques(
    tx: Prisma.TransactionClient,
    horarioId: string,
    asignacionId: string,
    bloques: readonly BloqueHorarioEntity[],
  ): Promise<void> {
    try {
      await tx.bloque_horario.createMany({
        data: bloques.map((bloque) => ({
          horario_id: horarioId,
          asignacion_curso_id: asignacionId,
          franja_horaria_id: bloque.franjaId,
          dia_semana: dia_semana[bloque.dia],
          espacio_id: bloque.espacioId,
        })),
      });
    } catch (error) {
      throw conflictoDeBloques(error, bloques);
    }
  }

  private async asegurarAsignacion(
    tx: Prisma.TransactionClient,
    horarioId: string,
    cambio: CambioAsignacion,
  ): Promise<string> {
    if (!cambio.previa) {
      const creada = await tx.asignacion_curso.create({
        data: {
          horario_id: horarioId,
          docente_id: cambio.asignacion.docenteId,
          componente_curricular_id: cambio.asignacion.componenteId,
        },
      });
      return creada.id;
    }

    if (cambio.docenteCambio) {
      await tx.asignacion_curso.update({
        where: { id: cambio.previa.id },
        data: { docente_id: cambio.asignacion.docenteId },
      });
    }
    return cambio.previa.id;
  }
}

/** Lo que se lee de cada franja ya ocupada: su día, su franja y la sección que la ocupa. */
const SELECCION_CHOQUE = {
  dia_semana: true,
  franja_horaria_id: true,
  asignacion_curso: { select: { horario: { select: { seccion_grado_anio_id: true } } } },
} satisfies Prisma.bloque_horarioSelect;

/** Bloques de ese docente, en esas franjas, en los demás horarios del mismo año. */
function filtroDeChoques(
  bloques: readonly BloqueHorarioEntity[],
  docenteId: string,
  horarioId: string,
  anioEscolarId: string,
): Prisma.bloque_horarioWhereInput {
  return {
    OR: bloques.map((bloque) => ({
      dia_semana: dia_semana[bloque.dia],
      franja_horaria_id: bloque.franjaId,
    })),
    asignacion_curso: {
      docente_id: docenteId,
      horario: {
        id: { not: horarioId },
        seccion_grado_anio: { anio_escolar_id: anioEscolarId },
      },
    },
  };
}

/**
 * Clases de otras secciones del año que, en esas celdas, ocupan ese espacio: como espacio propio o por
 * heredar el aula base de su sección.
 */
function filtroDeChoquesDeEspacio(
  bloques: readonly BloqueHorarioEntity[],
  espacioId: string,
  horarioId: string,
  anioEscolarId: string,
): Prisma.bloque_horarioWhereInput {
  return {
    OR: bloques.map((bloque) => ({
      dia_semana: dia_semana[bloque.dia],
      franja_horaria_id: bloque.franjaId,
    })),
    asignacion_curso: {
      horario: { id: { not: horarioId }, seccion_grado_anio: { anio_escolar_id: anioEscolarId } },
    },
    AND: {
      OR: [
        { espacio_id: espacioId },
        {
          espacio_id: null,
          asignacion_curso: { horario: { seccion_grado_anio: { espacio_id: espacioId } } },
        },
      ],
    },
  };
}

/**
 * Traduce el error de la base al insertar bloques: una celda ocupada o una franja que ya no existe
 * son conflictos que se le avisan al usuario; cualquier otro error se devuelve tal cual.
 */
function conflictoDeBloques(error: unknown, bloques: readonly BloqueHorarioEntity[]): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    if (JSON.stringify(error.meta?.target ?? '').includes('espacio')) {
      return new ConflictException({
        message: 'El espacio ya está ocupado por otra sección en alguna de las franjas',
        codigo: 'CRUCE',
        detalle: bloques.map((bloque) => ({
          tipo: TipoCruce.ESPACIO,
          dia: bloque.dia,
          franjaId: bloque.franjaId,
          espacioId: bloque.espacioId ?? undefined,
        })),
      });
    }
    return new ConflictException({
      message: 'Alguna de las franjas ya tiene una clase en esta sección',
      codigo: 'CRUCE',
      detalle: bloques.map((bloque) => ({
        tipo: TipoCruce.SECCION,
        dia: bloque.dia,
        franjaId: bloque.franjaId,
      })),
    });
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
    return new ConflictException(
      'La jornada del año cambió mientras se armaba el horario. Recargue la pantalla.',
    );
  }
  return error;
}
