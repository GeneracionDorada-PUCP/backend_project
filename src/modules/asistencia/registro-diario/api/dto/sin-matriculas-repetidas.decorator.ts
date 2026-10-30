import { registerDecorator, type ValidationOptions } from 'class-validator';

/**
 * Valida que ninguna matrícula aparezca dos veces en la lista. Si el valor no es una lista no se
 * pronuncia: de eso se encarga `@IsArray()`.
 */
export function SinMatriculasRepetidas(opcionesValidacion?: ValidationOptions): PropertyDecorator {
  return (objeto, propiedad) =>
    registerDecorator({
      name: 'sinMatriculasRepetidas',
      target: objeto.constructor,
      propertyName: propiedad as string,
      options: opcionesValidacion,
      validator: {
        validate(valor: unknown): boolean {
          if (!Array.isArray(valor)) {
            return true;
          }
          const matriculas = valor.map((item: { matriculaId?: unknown }) => item?.matriculaId);
          return new Set(matriculas).size === matriculas.length;
        },
      },
    });
}
