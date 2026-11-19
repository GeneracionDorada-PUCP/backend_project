import { ApiProperty } from '@nestjs/swagger';
import { TIPOS_ESPACIO, type TipoEspacio } from '../../dominio/tipos/espacio.types.js';

/** @description Espacio (aula o sala) tal como lo devuelve la API. */
export class EspacioRespuesta {
  @ApiProperty({ example: '123e4567-e89b-12d3-a456-426614174000' })
  id: string;

  @ApiProperty({ example: 'Sala de música' })
  nombre: string;

  @ApiProperty({ enum: TIPOS_ESPACIO, example: 'SALA_DE_MUSICA' })
  tipo: TipoEspacio;

  @ApiProperty({ nullable: true, example: 'Taller de música por turnos' })
  descripcion: string | null;

  @ApiProperty({ example: 25 })
  capacidad: number;

  @ApiProperty({ description: 'Falso si el espacio fue desactivado', example: true })
  activo: boolean;

  @ApiProperty()
  fechaCreacion: Date;

  @ApiProperty()
  fechaModificacion: Date;
}
