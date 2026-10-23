import { ApiProperty } from '@nestjs/swagger';

/**
 * @description Documento PDF adjunto a una matrícula
 */
export class DocumentoMatriculaEntity {
  @ApiProperty({ description: 'Nombre del archivo guardado', example: '1760000000000-dni.pdf' })
  nombre: string;

  @ApiProperty({ description: 'Tamaño en bytes' })
  tamanoBytes: number;

  @ApiProperty({ description: 'Fecha de carga' })
  fechaCarga: Date;
}
