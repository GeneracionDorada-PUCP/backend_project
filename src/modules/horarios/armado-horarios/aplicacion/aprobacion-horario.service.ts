import { Injectable } from '@nestjs/common';
import { ConsultaOcupacionDocente } from '../dominio/puertos/consulta-ocupacion-docente.js';
import { ConsultaOcupacionEspacio } from '../dominio/puertos/consulta-ocupacion-espacio.js';
import { RepositorioHorario } from '../dominio/puertos/repositorio-horario.js';
import { AdvertenciasHorarioService } from './advertencias-horario.service.js';
import { ContextoHorarioService, type ContextoEscritura } from './contexto-horario.service.js';
import { traducirErrorHorario } from './traducir-error-horario.js';

/**
 * @description Casos de uso de aprobación: aprobar un horario completo y reabrirlo para editarlo.
 */
@Injectable()
export class AprobacionHorarioService {
  constructor(
    private readonly contexto: ContextoHorarioService,
    private readonly horarios: RepositorioHorario,
    private readonly ocupacion: ConsultaOcupacionDocente,
    private readonly advertencias: AdvertenciasHorarioService,
    private readonly ocupacionEspacio: ConsultaOcupacionEspacio,
  ) {}

  /**
   * Aprueba el horario de la sección. Exige que esté completo, que cada clase tenga aula (su espacio
   * propio o el aula base de la sección) y que no haya cruces, y guarda quién lo aprobó y cuándo.
   */
  async aprobar(
    seccionId: string,
    aprobadorId: string,
    ahora: Date = new Date(),
  ): Promise<ContextoEscritura> {
    const contexto = await this.contexto.cargarParaEscritura(seccionId);
    const { seccion, horario, cursos } = contexto;

    const docenteIds = [...new Set(horario.asignaciones.map((a) => a.docenteId))];
    const [ocupacionDocente, advertencias, ocupacionDeEspacios] = await Promise.all([
      this.ocupacion.deDocentes(docenteIds, seccion.anioEscolarId, seccionId),
      this.advertencias.evaluar(horario, cursos),
      this.ocupacionEspacio.delAnio(seccion.anioEscolarId, seccionId),
    ]);
    const inconsistencias = this.advertencias.bloqueantes(advertencias);

    try {
      horario.aprobar(aprobadorId, ahora, cursos, ocupacionDocente, inconsistencias, {
        aulaBaseId: seccion.aulaBase?.id ?? null,
        ocupacion: ocupacionDeEspacios,
      });
    } catch (error) {
      throw traducirErrorHorario(error);
    }

    await this.horarios.guardar(horario);
    return contexto;
  }

  /**
   * Devuelve a borrador un horario aprobado para poder editarlo.
   */
  async reabrir(seccionId: string): Promise<ContextoEscritura> {
    const contexto = await this.contexto.cargarParaEscritura(seccionId);
    const { horario } = contexto;

    try {
      horario.reabrir();
    } catch (error) {
      throw traducirErrorHorario(error);
    }

    await this.horarios.guardar(horario);
    return contexto;
  }
}
