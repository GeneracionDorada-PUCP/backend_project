import { ApiProperty } from '@nestjs/swagger';

/** Apoderado nuevo creado junto con el estudiante. */
export class ApoderadoNuevoCreadoRespuesta {
  @ApiProperty({ format: 'uuid' })
  apoderadoId: string;

  @ApiProperty({ example: 'luis@familia.pe' })
  correoAcceso: string;
}

/** Lo creado al registrar un estudiante. */
export class EstudianteRegistradoRespuesta {
  @ApiProperty({ format: 'uuid' })
  estudianteId: string;

  @ApiProperty({ format: 'uuid' })
  personaId: string;

  @ApiProperty({ type: ApoderadoNuevoCreadoRespuesta, isArray: true })
  apoderadosNuevos: ApoderadoNuevoCreadoRespuesta[];

  @ApiProperty({
    description:
      'Correos de los apoderados nuevos cuya cuenta no se pudo generar; el estudiante y el apoderado quedaron creados',
    type: String,
    isArray: true,
  })
  cuentasPendientes: string[];
}
