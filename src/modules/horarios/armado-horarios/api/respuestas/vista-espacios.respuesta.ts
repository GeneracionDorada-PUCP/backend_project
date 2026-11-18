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

  @ApiProperty({ type: [EspacioDisponibleRespuesta] })
  disponibles: EspacioDisponibleRespuesta[];

  @ApiProperty({ type: [EspacioNoDisponibleRespuesta] })
  noDisponibles: EspacioNoDisponibleRespuesta[];
}
