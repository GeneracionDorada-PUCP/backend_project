import { ApiProperty } from '@nestjs/swagger';
import { parentesco } from '@prisma/client';
import type { Parentesco } from '../../dominio/tipos/vinculos.types.js';

/** Apoderado nuevo creado junto con el estudiante. */
export class ApoderadoNuevoCreadoRespuesta {
  @ApiProperty({ format: 'uuid' })
  apoderadoId: string;

  @ApiProperty({ example: 'luis@familia.pe' })
  correoAcceso: string;
}

const PARENTESCOS = Object.values(parentesco);

/** Un apoderado del estudiante tal como está guardado. */
export class ApoderadoDelEstudianteRespuesta {
  @ApiProperty({ format: 'uuid' })
  apoderadoId: string;

  @ApiProperty({ format: 'uuid' })
  personaId: string;

  @ApiProperty({ example: 'Marta Quispe Rojas' })
  nombreCompleto: string;

  @ApiProperty({ example: '40123456' })
  dni: string;

  @ApiProperty({ enum: PARENTESCOS })
  parentesco: Parentesco;

  @ApiProperty()
  esPrincipal: boolean;

  @ApiProperty({ description: 'Estudiantes que este apoderado tiene a cargo en total', example: 2 })
  cantidadEstudiantes: number;
}

/** Un estudiante a cargo del apoderado tal como está guardado. */
export class EstudianteDelApoderadoRespuesta {
  @ApiProperty({ format: 'uuid' })
  estudianteId: string;

  @ApiProperty({ example: 'Luis Pérez Quispe' })
  nombreCompleto: string;

  @ApiProperty({ example: '71234567' })
  dni: string;

  @ApiProperty({ nullable: true, type: String, description: 'Grado de su matrícula más reciente' })
  gradoActual: string | null;

  @ApiProperty({ enum: PARENTESCOS })
  parentesco: Parentesco;

  @ApiProperty({ description: 'Si este apoderado es el principal del estudiante' })
  esPrincipal: boolean;

  @ApiProperty({ description: 'Cuántos otros apoderados tiene el estudiante', example: 1 })
  otrosApoderados: number;

  @ApiProperty({ nullable: true, type: String, description: 'Su apoderado principal' })
  apoderadoPrincipal: string | null;
}

/** Lo que cambió al reemplazar los apoderados de un estudiante. */
export class ApoderadosReemplazadosRespuesta {
  @ApiProperty({ type: ApoderadoNuevoCreadoRespuesta, isArray: true })
  apoderadosNuevos: ApoderadoNuevoCreadoRespuesta[];

  @ApiProperty({
    type: String,
    isArray: true,
    description: 'Correos de los apoderados nuevos cuya cuenta no se pudo generar',
  })
  cuentasPendientes: string[];
}

/** Lo que cambió al reemplazar los estudiantes de un apoderado. */
export class EstudiantesReemplazadosRespuesta {
  @ApiProperty({ example: 1 })
  estudiantesCreados: number;

  @ApiProperty({ example: 0 })
  estudiantesVinculados: number;

  @ApiProperty({ example: 0 })
  estudiantesQuitados: number;
}
