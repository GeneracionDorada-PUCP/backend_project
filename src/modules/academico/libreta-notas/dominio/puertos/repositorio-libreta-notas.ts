import type { UsuarioAutenticado } from '../../../../../common/types/usuario-autenticado.js';
import type {
  DatosLibretaNotas,
  OpcionAnioLibreta,
  OpcionCursoLibreta,
  OpcionEstudianteLibreta,
} from '../libreta-notas.types.js';

export abstract class RepositorioLibretaNotas {
  abstract listarAnios(usuario: UsuarioAutenticado): Promise<OpcionAnioLibreta[]>;

  abstract listarCursos(anioEscolarId: string, usuario: UsuarioAutenticado): Promise<OpcionCursoLibreta[]>;

  abstract listarEstudiantes(
    anioEscolarId: string,
    usuario: UsuarioAutenticado,
  ): Promise<OpcionEstudianteLibreta[]>;

  abstract consultar(
    anioEscolarId: string,
    matriculaId: string,
    usuario: UsuarioAutenticado,
  ): Promise<DatosLibretaNotas | null>;
}
