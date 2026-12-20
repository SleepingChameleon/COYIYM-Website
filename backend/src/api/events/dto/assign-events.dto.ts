
import { IsInt, Min, Max } from 'class-validator';

export class AssignEventDto {
  @IsInt()
  @Max(2_147_483_647)
  @Min(1)
  eventId!: number;
}
