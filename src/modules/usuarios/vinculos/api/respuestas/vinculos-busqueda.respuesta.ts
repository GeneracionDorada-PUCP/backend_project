import { ApiProperty } from '@nestjs/swagger';

/** Apoderado vigente que coincide con la búsqueda. */
export class ApoderadoEncontradoRespuesta {
  @ApiProperty({ format: 'uuid' })
  apoderadoId: string;

  @ApiProperty({ example: 'Marta Quispe Rojas' })
  nombreCompleto: string;

  @ApiProperty({ example: '40123456' })
  dni: string;

  @ApiProperty({ description: 'Estudiantes que ya tiene a cargo', example: 2 })
  cantidadEstudiantes: number;
}

/** Estudiante vigente que coincide con la búsqueda. */
export class EstudianteEncontradoRespuesta {
  @ApiProperty({ format: 'uuid' })
  estudianteId: string;

  @ApiProperty({ example: 'Luis Pérez Quispe' })
  nombreCompleto: string;

  @ApiProperty({ example: '71234567' })
  dni: string;

  @ApiProperty({ description: 'Grado de su matrícula más reciente', nullable: true, type: String })
  gradoActual: string | null;

  @ApiProperty({ description: 'Su apoderado principal', nullable: true, type: String })
  apoderadoPrincipal: string | null;
}
