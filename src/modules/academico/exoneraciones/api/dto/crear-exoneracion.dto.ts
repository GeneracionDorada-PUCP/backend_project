import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { alcance_exoneracion } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class CrearExoneracionDto {
  @ApiProperty({ description: 'Matrícula a la que pertenece la solicitud' })
  @IsUUID('4')
  matriculaId!: string;

  @ApiProperty({ description: 'Área curricular cubierta' })
  @IsUUID('4')
  areaCurricularId!: string;

  @ApiProperty({ enum: alcance_exoneracion })
  @IsEnum(alcance_exoneracion)
  alcance!: alcance_exoneracion;

  @ApiPropertyOptional({ description: 'Obligatorio para alcance COMPETENCIA' })
  @ValidateIf((o) => o.alcance === alcance_exoneracion.COMPETENCIA)
  @IsNotEmpty()
  @IsUUID('4')
  competenciaId?: string;

  @ApiPropertyOptional({ description: 'Obligatorio para alcance ENTREGABLE' })
  @ValidateIf((o) => o.alcance === alcance_exoneracion.ENTREGABLE)
  @IsNotEmpty()
  @IsUUID('4')
  entregableId?: string;

  @ApiProperty({ example: '2026-03-01' })
  @IsDateString()
  fechaInicio!: string;

  @ApiPropertyOptional({ example: '2026-05-31', nullable: true })
  @IsOptional()
  @IsDateString()
  fechaFin?: string | null;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  motivo?: string;
}
