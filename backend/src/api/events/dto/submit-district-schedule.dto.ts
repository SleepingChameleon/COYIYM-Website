import {
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from "class-validator";

export class SubmitDistrictScheduleDto {
  @IsInt()
  @Min(1)
  eventId: number;

  @IsDateString()
  startsAt: string;

  @IsDateString()
  endsAt: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  venue: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;
}