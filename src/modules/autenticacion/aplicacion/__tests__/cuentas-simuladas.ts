import { vi } from 'vitest';
import type { RepositorioCuentas } from '../../dominio/puertos/repositorio-cuentas.js';

/**
 * Puerto de cuentas simulado para las pruebas del servicio de autenticación. Cada operación responde, por
 * omisión, como si no hubiera nada que encontrar o escribir; cada prueba reemplaza solo lo que necesita.
 *
 * @param cuenta cuenta con sus relaciones que devuelven las lecturas de la cuenta (`null` si no existe)
 */
export function crearCuentasSimuladas(cuenta: unknown = null) {
  return {
    buscarPorId: vi.fn().mockImplementation(() => Promise.resolve(cuenta)),
    buscarPorCorreo: vi.fn().mockResolvedValue(null),
    buscarPorCorreoConRelaciones: vi.fn().mockImplementation(() => Promise.resolve(cuenta)),
    registrarAccesoCorrecto: vi.fn().mockImplementation(() => Promise.resolve(cuenta)),
    guardarContrasena: vi.fn().mockResolvedValue(undefined),
    guardarIntentosFallidos: vi.fn().mockResolvedValue(undefined),
    buscarPersona: vi.fn().mockResolvedValue(null),
    personaTieneCuenta: vi.fn().mockResolvedValue(false),
    correoEnUso: vi.fn().mockResolvedValue(false),
    buscarRolPorNombre: vi.fn().mockResolvedValue(null),
    personaEsApoderado: vi.fn().mockResolvedValue(false),
    crearCuentaTemporal: vi.fn().mockResolvedValue({ id: 'cta-1' }),
  };
}

/** El mismo puerto simulado, tipado como el puerto real para pasarlo al constructor del servicio. */
export const comoPuerto = (cuentas: ReturnType<typeof crearCuentasSimuladas>): RepositorioCuentas =>
  cuentas as unknown as RepositorioCuentas;
