import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Max, Min, MinLength } from 'class-validator';

/**
 * @description Variables de entorno que el backend necesita para arrancar.
 * Se validan al iniciar la aplicación para fallar con un mensaje claro cuando falta alguna
 * o tiene un valor inválido, en lugar de un error técnico más adelante.
 */
export class VariablesEntorno {
  @IsString({ message: 'DATABASE_URL es obligatoria' })
  @Matches(/^postgres(ql)?:\/\/.+/, {
    message:
      'DATABASE_URL debe ser una URL de PostgreSQL (postgresql://usuario:clave@host:5432/base)',
  })
  DATABASE_URL: string;

  @IsString({ message: 'JWT_SECRET es obligatoria' })
  @MinLength(32, { message: 'JWT_SECRET debe tener al menos 32 caracteres' })
  @Matches(/^(?!GENERAR_CON)/, {
    message: 'JWT_SECRET sigue con el valor de ejemplo; genere uno propio (ver README)',
  })
  JWT_SECRET: string;

  @IsOptional()
  @Matches(/^\d+\s?(s|m|h|d)?$/, {
    message: 'JWT_EXPIRES_IN debe ser una duración como 8h, 30m o 3600',
  })
  JWT_EXPIRES_IN?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'PORT debe ser un número entero' })
  @Min(1, { message: 'PORT debe estar entre 1 y 65535' })
  @Max(65535, { message: 'PORT debe estar entre 1 y 65535' })
  PORT?: number;

  @IsOptional()
  @IsString({ message: 'SMTP_HOST debe ser texto' })
  SMTP_HOST?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'SMTP_PORT debe ser un número entero' })
  @Min(1, { message: 'SMTP_PORT debe estar entre 1 y 65535' })
  @Max(65535, { message: 'SMTP_PORT debe estar entre 1 y 65535' })
  SMTP_PORT?: number;

  @IsOptional()
  @IsString({ message: 'SMTP_USER debe ser texto' })
  SMTP_USER?: string;

  @IsOptional()
  @IsString({ message: 'SMTP_PASS debe ser texto' })
  SMTP_PASS?: string;

  @IsOptional()
  @IsString({ message: 'SMTP_FROM debe ser texto' })
  SMTP_FROM?: string;
}
