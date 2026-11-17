import { ApiProperty } from '@nestjs/swagger';

/**
 * @description Datos personales de la ficha de una persona. La fecha de nacimiento va como AAAA-MM-DD.
 */
export class FichaPersonaRespuesta {
  @ApiProperty({ description: 'Identificador de la persona (UUID)' })
  personaId: string;

  @ApiProperty({ example: 'Ana María' })
  nombres: string;

  @ApiProperty({ example: 'Quispe' })
  apellidoPaterno: string;

  @ApiProperty({ nullable: true, type: String, example: 'Rojas' })
  apellidoMaterno: string | null;

  @ApiProperty({ example: '12345678' })
  dni: string;

  @ApiProperty({ description: 'Fecha de nacimiento (AAAA-MM-DD)', example: '1985-05-12' })
  fechaNacimiento: string;

  @ApiProperty({ nullable: true, type: String, example: 'Femenino' })
  genero: string | null;

  @ApiProperty({ nullable: true, type: String, example: '987654321' })
  telefono: string | null;

  @ApiProperty({ nullable: true, type: String, example: 'Av. Universitaria 1801, San Miguel' })
  direccion: string | null;
}
