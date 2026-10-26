
import { IsInt, Min } from 'class-validator';

export class AssignEventDto {
  @IsInt()
  @Min(1)
  eventId!: number;
}
