import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { VariablesEntorno } from './variables-entorno.js';

/**
 * Valida las variables de entorno al arrancar la aplicación (se usa en `ConfigModule.forRoot`).
 * Lanza un error que lista cada problema encontrado, sin incluir los valores para no exponer secretos.
 *
 * @param config variables leídas del archivo `.env` y del entorno
 * @returns las mismas variables, sin modificar, cuando todas son válidas
 */
export function validarEntorno(config: Record<string, unknown>): Record<string, unknown> {
  const variables = plainToInstance(VariablesEntorno, config);
  const errores = validateSync(variables);

  if (errores.length > 0) {
    const detalle = errores
      .flatMap((error) => Object.values(error.constraints ?? {}))
      .map((mensaje) => `  - ${mensaje}`)
      .join('\n');
    throw new Error(`Variables de entorno inválidas:\n${detalle}`);
  }

  return config;
}
