/**
 * @description Pruebas de las reglas de edición del servicio de docentes y de las tutorías, con repositorios falsos.
 */
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { LoggerService } from '../../../../../common/logger/logger.service.js';
import { DocenteEntity } from '../../dominio/docente.entity.js';
import type { RepositorioCargaDocente } from '../../dominio/puertos/repositorio-carga-docente.js';
import type { RepositorioDocentes } from '../../dominio/puertos/repositorio-docentes.js';
import { AsignacionesDocenteService } from '../asignaciones-docente.service.js';
import { DocentesService } from '../docentes.service.js';
import { TutoriasDocenteService } from '../tutorias-docente.service.js';

function docente(): DocenteEntity {
  return new DocenteEntity({
    id: 'doc-1',
    codigoDocente: 'DOC-1',
    persona: { id: 'persona-1', dni: '12345678' } as DocenteEntity['persona'],
  });
}

function crear(dadoDeBaja = false, existe = true) {
  const repositorio = {
    listar: vi.fn().mockResolvedValue([docente()]),
    obtener: vi.fn().mockResolvedValue(existe ? { docente: docente(), dadoDeBaja } : null),
    codigoEnUso: vi.fn().mockResolvedValue(false),
    dniEnUso: vi.fn().mockResolvedValue(false),
    componentesPorIds: vi.fn().mockResolvedValue([]),
    guardarCambios: vi.fn().mockResolvedValue(undefined),
  };
  const carga = {
    tutorias: vi.fn().mockResolvedValue([{ id: 's1' }, { id: 's2' }]),
    asignaciones: vi.fn().mockResolvedValue([]),
    docenteDeLaCuenta: vi.fn().mockResolvedValue({ id: 'doc-1' }),
    asignacion: vi.fn().mockResolvedValue(null),
  };
  const logger = { log: vi.fn(), warn: vi.fn() } as unknown as LoggerService;
  const asignaciones = new AsignacionesDocenteService(
    carga as unknown as RepositorioCargaDocente,
    repositorio as unknown as RepositorioDocentes,
    logger,
  );
  return {
    servicio: new DocentesService(
      repositorio as unknown as RepositorioDocentes,
      asignaciones,
      logger,
    ),
    tutorias: new TutoriasDocenteService(
      carga as unknown as RepositorioCargaDocente,
      repositorio as unknown as RepositorioDocentes,
      logger,
    ),
    asignaciones,
    repositorio,
    carga,
  };
}

describe('DocentesService: consulta', () => {
  it('findAll pide al repositorio solo el estado de actividad', async () => {
    const { servicio, repositorio } = crear();

    await servicio.findAll({ activo: false });

    expect(repositorio.listar).toHaveBeenCalledWith(false);
  });

  it('findOne responde 404 si el docente no existe', async () => {
    await expect(crear(false, false).servicio.findOne('x')).rejects.toThrow(
      new NotFoundException('Docente no encontrado'),
    );
  });
});

describe('DocentesService.update', () => {
  it('un docente dado de baja no se edita: se reactiva desde los roles', async () => {
    const { servicio, repositorio } = crear(true);

    await expect(servicio.update('doc-1', { nombres: 'Ana' })).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(repositorio.guardarCambios).not.toHaveBeenCalled();
  });

  it('rechaza con conflicto un código o un DNI nuevos que ya existen', async () => {
    const { servicio, repositorio } = crear();
    repositorio.codigoEnUso.mockResolvedValue(true);
    await expect(servicio.update('doc-1', { codigoDocente: 'DOC-9' })).rejects.toThrow(
      new ConflictException("Ya existe un docente registrado con el código 'DOC-9'"),
    );

    repositorio.codigoEnUso.mockResolvedValue(false);
    repositorio.dniEnUso.mockResolvedValue(true);
    await expect(servicio.update('doc-1', { dni: '99999999' })).rejects.toThrow(
      new ConflictException("Ya existe una persona registrada con el DNI '99999999'"),
    );
  });

  it('rechaza con 404 especialidades que no existen y con 400 las de un área no vigente', async () => {
    const { servicio, repositorio } = crear();
    repositorio.componentesPorIds.mockResolvedValue([{ id: 'c1', areaNoVigente: false }]);
    await expect(
      servicio.update('doc-1', { componentesCurricularesIds: ['c1', 'c2'] }),
    ).rejects.toThrow(
      new NotFoundException(
        'Los siguientes componentes curriculares (especialidades) no existen: c2',
      ),
    );

    repositorio.componentesPorIds.mockResolvedValue([{ id: 'c1', areaNoVigente: true }]);
    await expect(
      servicio.update('doc-1', { componentesCurricularesIds: ['c1'] }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('escribe los cambios normalizados, invalida la memoria y devuelve el docente', async () => {
    const { servicio, asignaciones, repositorio } = crear();
    const invalidar = vi.spyOn(asignaciones, 'invalidarCacheAsignaciones');

    const resultado = await servicio.update('doc-1', {
      nombres: ' Ana ',
      codigoDocente: ' DOC-2 ',
      activo: false,
    });

    expect(repositorio.guardarCambios).toHaveBeenCalledWith('doc-1', 'persona-1', {
      persona: { nombres: 'Ana' },
      codigoDocente: 'DOC-2',
      fechaIngreso: undefined,
      activo: false,
      componentesCurricularesIds: undefined,
    });
    expect(invalidar).toHaveBeenCalledTimes(1);
    expect(resultado.id).toBe('doc-1');
  });
});

describe('TutoriasDocenteService', () => {
  it('lista las secciones donde el docente es tutor, del año pedido', async () => {
    const { tutorias, carga } = crear();

    const lista = await tutorias.findTutorias('doc-1', { anioEscolarId: 'a1' });

    expect(carga.tutorias).toHaveBeenCalledWith('doc-1', 'a1');
    expect(lista).toHaveLength(2);
  });

  it('responde 404 si el docente no existe', async () => {
    await expect(crear(false, false).tutorias.findTutorias('x', {})).rejects.toThrow(
      new NotFoundException('Docente no encontrado'),
    );
  });
});

describe('AsignacionesDocenteService', () => {
  it('«mis asignaciones» responde 404 si la cuenta no tiene perfil de docente', async () => {
    const { asignaciones, carga } = crear();
    carga.docenteDeLaCuenta.mockResolvedValue(null);

    await expect(asignaciones.findMisAsignaciones('c1', {})).rejects.toThrow(
      new NotFoundException('No se encontró un perfil de docente asociado a la cuenta de usuario'),
    );
  });

  it('el detalle de una asignación ajena o inexistente responde 404', async () => {
    const { asignaciones } = crear();

    await expect(asignaciones.findMiAsignacionPorId('c1', 'asig-9')).rejects.toThrow(
      new NotFoundException(
        "Asignación de curso con id 'asig-9' no encontrada o no pertenece al docente",
      ),
    );
  });
});
