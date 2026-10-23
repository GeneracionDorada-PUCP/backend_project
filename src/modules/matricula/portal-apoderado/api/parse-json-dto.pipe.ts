import {
  BadRequestException,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  PipeTransform,
} from '@nestjs/common';
import type { Type } from '@nestjs/common';
import type { Request } from 'express';
import { plainToInstance } from 'class-transformer';
import { validate, ValidationError } from 'class-validator';

/**
 * @description Convierte y valida un campo de texto JSON de un formulario multipart. En un
 * multipart los PDF van como archivos y los datos del formulario como texto, así que el
 * ValidationPipe global no puede validarlos: este pipe aplica las mismas reglas del DTO.
 */
@Injectable()
export class ParseJsonDtoPipe<T extends object> implements PipeTransform<unknown, Promise<T>> {
  constructor(private readonly dto: Type<T>) {}

  async transform(valor: unknown): Promise<T> {
    if (typeof valor !== 'string' || valor.trim() === '') {
      throw new BadRequestException('Envíe los datos del formulario en el campo "datos"');
    }
    let plano: unknown;
    try {
      plano = JSON.parse(valor);
    } catch {
      throw new BadRequestException('El campo "datos" no contiene un JSON válido');
    }

    const instancia = plainToInstance(this.dto, plano);
    const errores = await validate(instancia, { whitelist: true });
    if (errores.length > 0) {
      throw new BadRequestException(this.aplanar(errores));
    }
    return instancia;
  }

  private aplanar(errores: ValidationError[]): string[] {
    return errores.flatMap((error) => [
      ...Object.values(error.constraints ?? {}),
      ...this.aplanar(error.children ?? []),
    ]);
  }
}

/**
 * Lee el campo de texto `datos` de un formulario multipart. Se usa con `ParseJsonDtoPipe`:
 * `@CampoDatos(new ParseJsonDtoPipe(MiDto))`. Al ser un decorador propio, el ValidationPipe
 * global no intenta validar el texto crudo como si fuera el DTO.
 */
export const CampoDatos = createParamDecorator(
  (_dato: unknown, contexto: ExecutionContext): unknown =>
    contexto.switchToHttp().getRequest<Request>().body?.datos,
);
