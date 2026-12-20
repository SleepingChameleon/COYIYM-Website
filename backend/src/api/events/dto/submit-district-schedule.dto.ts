import {
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  Max,
  Matches
} from "class-validator";

const TZ_REQUIRED = /T.*(?:Z|[+-]\d{2}:\d{2})$/;
const TZ_MESSAGE =
  'Date-time must include a timezone (for example 2026-12-25T10:00:00+08:00).';

export class SubmitDistrictScheduleDto {
  @IsInt()
  @Max(2_147_483_647)
  @Min(1)
  eventId: number;

  @IsDateString({ strict: true , strictSeparator: true })
  @Matches(TZ_REQUIRED, { message: TZ_MESSAGE })
  startsAt: string;

  @IsDateString({ strict: true , strictSeparator: true })
  @Matches(TZ_REQUIRED, { message: TZ_MESSAGE })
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