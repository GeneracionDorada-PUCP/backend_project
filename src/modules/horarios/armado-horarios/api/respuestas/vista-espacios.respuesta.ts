import { ApiProperty } from '@nestjs/swagger';

/** Espacio (aula o sala) que se puede elegir para una clase. */
export class EspacioDisponibleRespuesta {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Sala de música' })
  nombre: string;

  @ApiProperty({ example: 'SALA_DE_MUSICA' })
  tipo: string;

  @ApiProperty({ example: 35 })
  capacidad: number;
}

/** Aula base de la sección. */
export class AulaBaseRespuesta {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Aula 101' })
  nombre: string;

  @ApiProperty({ example: 35 })
  capacidad: number;
}

export class MotivoNoDisponibleRespuesta {
  @ApiProperty({ enum: ['OCUPADO', 'CAPACIDAD_INSUFICIENTE'] })
  codigo: 'OCUPADO' | 'CAPACIDAD_INSUFICIENTE';

  @ApiProperty({ example: 'Ocupado por 2.º B' })
  mensaje: string;

  @ApiProperty({ format: 'uuid', required: false, description: 'Sección que ocupa el espacio' })
  seccionId?: string;
}

export class EspacioNoDisponibleRespuesta {
  @ApiProperty({ type: EspacioDisponibleRespuesta })
  espacio: EspacioDisponibleRespuesta;

  @ApiProperty({ type: MotivoNoDisponibleRespuesta })
  motivo: MotivoNoDisponibleRespuesta;
}

/** Respuesta de `GET /horarios/secciones/:id/espacios`. */
export class VistaEspaciosRespuesta {
  @ApiProperty({
    type: AulaBaseRespuesta,
    nullable: true,
    description: 'Aula base de la sección: la opción por defecto de toda clase sin espacio propio',
  })
  aulaBase: AulaBaseRespuesta | null;

  @ApiProperty({
    nullable: true,
    description:
      'Si otra sección ya usa el aula base en esas franjas, quién es; guardar la clase con el aula base chocaría',
    example: { seccionId: 'f357c6a2-d7df-439b-b38a-ffe594f5d4ad', mensaje: 'Ocupada por 2.º B' },
  })
  aulaBaseOcupada: { seccionId?: string; mensaje: string } | null;

  @ApiProperty({ type: [EspacioDisponibleRespuesta] })
  disponibles: EspacioDisponibleRespuesta[];

  @ApiProperty({ type: [EspacioNoDisponibleRespuesta] })
  noDisponibles: EspacioNoDisponibleRespuesta[];
}
