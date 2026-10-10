import { describe, expect, it, vi } from 'vitest';
import type { RepositorioAuditoria } from '../dominio/repositorio-auditoria.js';
import { DatosRegistroAuditoria, ResultadoAuditoria } from '../dominio/registro-auditoria.types.js';
import { AuditoriaService } from './auditoria.service.js';

const evento: DatosRegistroAuditoria = {
  cuentaUsuarioId: '2f6a3b5e-3c1d-4d6e-9a7b-1c2d3e4f5a6b',
  ip: '10.0.0.5',
  accion: 'CREAR_ESTUDIANTE',
  entidadAfectada: 'estudiante',
  entidadId: null,
  resultado: ResultadoAuditoria.EXITO,
};

describe('AuditoriaService', () => {
  it('entrega el evento al repositorio', async () => {
    const registrar = vi.fn().mockResolvedValue(undefined);
    const repositorio: RepositorioAuditoria = { registrar };

    await new AuditoriaService(repositorio).registrar(evento);

    expect(registrar).toHaveBeenCalledWith(evento);
  });

  it('no propaga el error cuando el repositorio falla', async () => {
    const repositorio: RepositorioAuditoria = {
      registrar: vi.fn().mockRejectedValue(new Error('base de datos caída')),
    };

    await expect(new AuditoriaService(repositorio).registrar(evento)).resolves.toBeUndefined();
  });
});
