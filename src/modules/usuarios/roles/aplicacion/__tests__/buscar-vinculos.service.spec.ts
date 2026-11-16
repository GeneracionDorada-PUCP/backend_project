import { describe, expect, it, vi } from 'vitest';
import { BuscarVinculosService } from '../buscar-vinculos.service.js';

function crear() {
  const repositorio = {
    buscarApoderados: vi.fn().mockResolvedValue([{ apoderadoId: 'a1' }]),
    buscarEstudiantes: vi.fn().mockResolvedValue([{ estudianteId: 'e1' }]),
  };
  return { repositorio, servicio: new BuscarVinculosService(repositorio as never) };
}

describe('BuscarVinculosService', () => {
  it('CA-32: con menos de 2 caracteres responde vacío sin consultar', async () => {
    const { repositorio, servicio } = crear();

    expect(await servicio.apoderados(' a ')).toEqual([]);
    expect(await servicio.estudiantes('')).toEqual([]);
    expect(repositorio.buscarApoderados).not.toHaveBeenCalled();
    expect(repositorio.buscarEstudiantes).not.toHaveBeenCalled();
  });

  it('CA-32: con 2 o más caracteres consulta con el criterio sin espacios sobrantes', async () => {
    const { repositorio, servicio } = crear();

    expect(await servicio.apoderados('  Quispe ')).toEqual([{ apoderadoId: 'a1' }]);
    expect(await servicio.estudiantes('7123')).toEqual([{ estudianteId: 'e1' }]);
    expect(repositorio.buscarApoderados).toHaveBeenCalledWith('Quispe');
    expect(repositorio.buscarEstudiantes).toHaveBeenCalledWith('7123');
  });
});
