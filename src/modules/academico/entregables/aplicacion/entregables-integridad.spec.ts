import { describe, expect, it } from 'vitest';
import { escenarioEntregables as escenario } from '../../../../../test/fixtures/entregables-memoria.doble.js';

describe('AC09: publicación e integridad de toda la jerarquía', () => {
  it.each([0, 1, 2, 100])(
    'publica con %i niveles habilitados sin cambiar otros nodos ni pesos',
    async (profundidad) => {
      const e = escenario();
      let padre = 'nodo';
      for (let i = 0; i < profundidad; i++) {
        const id = `nivel-${i}`;
        e.registros.push(e.base(id, padre, 'HABILITADO'));
        padre = id;
      }
      const anteriores = e.registros.slice(1).map((r) => ({ ...r }));
      await e.publicar();
      expect(e.registros[0].estado).toBe('HABILITADO');
      expect(e.registros.slice(1)).toEqual(anteriores);
      expect(e.escrituras).toEqual([{ estado: 'HABILITADO' }]);
    },
  );
  it.each(['BORRADOR', 'CERRADO'])(
    'rechaza nieto %s aunque el hijo esté habilitado',
    async (estado) => {
      const e = escenario();
      e.registros.push(e.base('hijo', 'nodo', 'HABILITADO'), e.base('nieto', 'hijo', estado));
      await expect(e.publicar()).rejects.toThrow(/descendientes/);
      expect(e.escrituras).toEqual([]);
    },
  );
  it('ignora hoja eliminada sin ocultar descendientes activos bajo un eliminado', async () => {
    const e = escenario();
    e.registros.push({ ...e.base('eliminado', 'nodo'), fecha_eliminacion: new Date() });
    await e.publicar();
    const otro = escenario();
    otro.registros.push(
      { ...otro.base('eliminado', 'nodo'), fecha_eliminacion: new Date() },
      otro.base('nieto', 'eliminado', 'HABILITADO'),
    );
    await expect(otro.publicar()).rejects.toThrow(/ancestro eliminado/);
  });
  it.each(['HABILITADO', 'CERRADO'])('rechaza republicar %s', async (estado) => {
    await expect(escenario(estado).publicar()).rejects.toThrow(/transición/);
  });
  it.each(['BORRADOR', 'CERRADO', 'OTRO'])(
    'rechaza transición de habilitado a %s',
    async (estado) => {
      await expect(
        escenario('HABILITADO').servicio.update(
          'nodo',
          { estado: estado as 'BORRADOR' },
          'cuenta',
          ['Docente'],
        ),
      ).rejects.toThrow(/transición/);
    },
  );
  it.each(['HABILITADO', 'CERRADO'])('POST nunca crea directamente %s', async (estado) => {
    const e = escenario();
    await expect(
      e.servicio.create(
        {
          titulo: 'Nuevo',
          descripcion: 'Consigna',
          pesoComponente: 5,
          asignacionCursoId: 'curso',
          periodoAcademicoId: 'periodo',
          estado: estado as 'HABILITADO',
        },
        'cuenta',
        ['Docente'],
      ),
    ).rejects.toThrow(/BORRADOR/);
    expect(e.registros).toHaveLength(1);
  });
  it('rechaza publicación mezclada con pedagogía, peso o relaciones', async () => {
    for (const datos of [
      { titulo: 'Cambio' },
      { competenciaId: 'competencia' },
      { pesoComponente: 9 },
      { entregable_padre_id: null },
    ]) {
      await expect(escenario().publicar(datos)).rejects.toThrow(/solo admite el estado/);
    }
  });
  it('rechaza pedagogía incompleta y contexto inconsistente de descendientes', async () => {
    const e = escenario();
    e.registros[0].descripcion = '';
    await expect(e.publicar()).rejects.toThrow(/descripción/);
    const otro = escenario();
    otro.registros.push({
      ...otro.base('hijo', 'nodo', 'HABILITADO'),
      asignacion_curso_id: 'ajeno',
    });
    await expect(otro.publicar()).rejects.toThrow(/contexto/);
  });
  it('rechaza ciclos existentes y reparentado circular', async () => {
    const e = escenario();
    e.registros[0].entregable_padre_id = 'nodo';
    await expect(e.publicar()).rejects.toThrow(/circular/);
    const otro = escenario();
    otro.registros.push(otro.base('hijo', 'nodo'));
    await expect(
      otro.servicio.update('nodo', { entregablePadreId: 'hijo' }, 'cuenta', ['Docente']),
    ).rejects.toThrow(/circular/);
  });
  it.each(['HABILITADO', 'CERRADO'])(
    'protege descendiente histórico bajo ancestro %s',
    async (estado) => {
      for (const operacion of ['crear', 'editar', 'borrar', 'mover', 'competencia']) {
        const e = escenario();
        e.registros[0].entregable_padre_id = 'intermedio';
        e.registros.push(e.base('intermedio', 'ancestro'), e.base('ancestro', null, estado));
        const accion =
          operacion === 'crear'
            ? e.crearHijo()
            : operacion === 'borrar'
              ? e.servicio.remove('nodo', 'cuenta', ['Docente'])
              : e.servicio.update(
                  'nodo',
                  operacion === 'mover'
                    ? { entregablePadreId: null }
                    : operacion === 'competencia'
                      ? { competenciaId: 'competencia' }
                      : { titulo: 'Cambio' },
                  'cuenta',
                  ['Docente'],
                );
        await expect(accion).rejects.toThrow(/ancestro publicado o cerrado/);
        expect(e.escrituras).toEqual([]);
        expect(e.registros).toHaveLength(3);
      }
    },
  );
  it('protege la rama destino y los alias snake_case', async () => {
    const e = escenario();
    e.registros.push(e.base('destino', null, 'HABILITADO'));
    await expect(
      e.servicio.update('nodo', { entregable_padre_id: 'destino' }, 'cuenta', ['Docente']),
    ).rejects.toThrow(/publicado/);
    await expect(
      e.servicio.update(
        'nodo',
        { entregablePadreId: null, entregable_padre_id: 'destino' },
        'cuenta',
        ['Docente'],
      ),
    ).rejects.toThrow(/contradictorios/);
  });
  it('conserva competencia en el padre y rechaza hijo con competencia individual bajo padre con competencia', async () => {
    const e = escenario();
    e.registros.push(e.base('hijo', 'nodo'));
    e.registros[1].competencia_id = 'competencia';
    await expect(
      e.servicio.update('nodo', { competenciaId: 'competencia' }, 'cuenta', ['Docente']),
    ).rejects.toThrow(/asociadas/);
    const otro = escenario();
    otro.registros[0].competencia_id = 'competencia';
    const hijoCreado = await otro.crearHijo();
    expect(hijoCreado).toBeDefined();
    expect(otro.registros[0].competencia_id).toBe('competencia');
  });
});

describe('AC10: contexto activo, autorización y atomicidad', () => {
  it.each(['HABILITADO', 'CERRADO'])(
    'solo peso sigue autorizado en %s durante periodo abierto',
    async (estado) => {
      const e = escenario(estado);
      await e.reponderar();
      await e.servicio.update('nodo', { peso_componente: 0 }, 'cuenta', ['Docente']);
      expect(e.registros[0]).toMatchObject({ estado, peso_componente: 0, titulo: 'Actividad' });
      expect(e.escrituras).toEqual([{ peso_componente: 13 }, { peso_componente: 0 }]);
      await expect(
        e.servicio.update('nodo', { pesoComponente: 5, titulo: 'Cambio' }, 'cuenta', ['Docente']),
      ).rejects.toThrow(/publicado/);
    },
  );
  it.each(['periodo', 'anio', 'contexto', 'docente'])(
    'rechaza lote e individual con %s inválido',
    async (invalido) => {
      const e = escenario('HABILITADO');
      if (invalido === 'periodo') {
        e.periodo.estado = 'CERRADO';
      }
      if (invalido === 'anio') {
        e.periodo.anio_escolar.activo = 'CERRADO';
      }
      if (invalido === 'contexto') {
        e.asignacion.horario.seccion_grado_anio.anio_escolar_id = 'otro';
      }
      if (invalido === 'docente') {
        e.prisma.asignacion_curso.findFirst.mockResolvedValue(null);
      }
      await expect(e.reponderar()).rejects.toThrow();
      await expect(
        e.servicio.update('nodo', { pesoComponente: 5 }, 'cuenta', ['Docente']),
      ).rejects.toThrow();
      expect(e.escrituras).toEqual([]);
    },
  );
  it.each(['inexistente', 'eliminado', 'ajeno', 'duplicado', 'peso'])(
    'rechaza lote con elemento %s antes de escribir',
    async (invalido) => {
      const e = escenario('HABILITADO');
      if (invalido !== 'inexistente') {
        e.registros.push(e.base('segundo'));
      }
      if (invalido === 'eliminado') {
        e.registros[1].fecha_eliminacion = new Date();
      }
      if (invalido === 'ajeno') {
        e.registros[1].asignacion_curso_id = 'otro';
      }
      await expect(
        e.reponderar([
          { id: 'nodo', pesoComponente: 2 },
          {
            id: invalido === 'duplicado' ? 'nodo' : 'segundo',
            pesoComponente: invalido === 'peso' ? Number.NaN : 3,
          },
        ]),
      ).rejects.toThrow();
      expect(e.escrituras).toEqual([]);
      expect(e.registros[0].peso_componente).toBe(7);
    },
  );
  it('rollback de todo el lote si falla una escritura posterior', async () => {
    const e = escenario('HABILITADO');
    e.registros.push(e.base('segundo'));
    e.control.fallarEscritura = 2;
    await expect(
      e.reponderar([
        { id: 'nodo', pesoComponente: 2 },
        { id: 'segundo', pesoComponente: 3 },
      ]),
    ).rejects.toThrow(/persistencia/);
    expect(e.registros.map((r) => r.peso_componente)).toEqual([7, 7]);
  });
});

describe('Coordinación transaccional simulada; integración PostgreSQL pendiente', () => {
  it.each(['crear', 'publicar'])(
    'si %s llega primero, solo una operación puede completar',
    async (primera) => {
      const e = escenario();
      let adquirido!: () => void;
      let continuar!: () => void;
      const adquisicion = new Promise<void>((r) => {
        adquirido = r;
      });
      const pausa = new Promise<void>((r) => {
        continuar = r;
      });
      e.control.alAdquirirBloqueo = async () => {
        adquirido();
        await pausa;
      };
      const inicial = primera === 'crear' ? e.crearHijo() : e.publicar();
      await adquisicion;
      const concurrente = primera === 'crear' ? e.publicar() : e.crearHijo();
      continuar();
      const resultados = await Promise.allSettled([inicial, concurrente]);
      expect(resultados.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
      expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(
        e.registros[0].estado === 'HABILITADO' &&
          e.registros.some((r) => r.entregable_padre_id === 'nodo' && r.estado === 'BORRADOR'),
      ).toBe(false);
      expect(
        e.consultas.filter((r) => r.sql.includes('pg_advisory_xact_lock')).map((r) => r.valores),
      ).toEqual([
        [3909, 'curso:periodo'],
        [3909, 'curso:periodo'],
      ]);
      expect(
        e.prisma.$transaction.mock.calls.every(
          (r) => (r[1] as { isolationLevel: string }).isolationLevel === 'ReadCommitted',
        ),
      ).toBe(true);
    },
  );
  it('bloquea contextos origen/destino en orden estable, sin duplicados', async () => {
    const e = escenario();
    await e.servicio.update('nodo', { asignacionCursoId: 'aaa' }, 'cuenta', ['Docente']);
    expect(
      e.consultas.filter((r) => r.sql.includes('pg_advisory_xact_lock')).map((r) => r.valores[1]),
    ).toEqual(['aaa:periodo', 'curso:periodo']);
    expect(e.consultas.filter((r) => r.sql.includes('FOR SHARE'))).toHaveLength(3);
  });
  it('verifica titularidad en destino al cambiar de asignación', async () => {
    const e = escenario();
    e.prisma.asignacion_curso.findFirst.mockImplementation(async ({ where }) =>
      where.id === 'curso' ? e.asignacion : null,
    );
    await expect(
      e.servicio.update('nodo', { asignacionCursoId: 'ajeno' }, 'cuenta', ['Docente']),
    ).rejects.toThrow(/permisos/);
    expect(e.escrituras).toEqual([]);
  });
});
