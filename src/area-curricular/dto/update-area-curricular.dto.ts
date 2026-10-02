import { PartialType } from '@nestjs/mapped-types';
import { CreateAreaCurricularDto } from './create-area-curricular.dto.js';

export class UpdateAreaCurricularDto extends PartialType(CreateAreaCurricularDto) { }