import { IsUUID, IsNotEmpty } from 'class-validator';

export class CreateDocenteComponenteDto {
    @IsUUID()
    @IsNotEmpty()
    docente_id: string;

    @IsUUID()
    @IsNotEmpty()
    componente_curricular_id: string;
}
