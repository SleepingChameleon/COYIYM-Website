import {
  IsDateString,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  IsEnum,
  MinLength,
} from 'class-validator';

const TZ_REQUIRED = /T.*(?:Z|[+-]\d{2}:\d{2})$/;
const TZ_MESSAGE =
  'Date-time must include a timezone (for example 2026-12-25T10:00:00+08:00).';

export class CreateEventDto {
  @IsString()
  @MinLength(3)
  @MaxLength(250)
  @Matches(/\S/, {
    message: 'Title should contain at least one non-whitespace character',
  })
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  location?: string;

  @IsDateString({ strict: true, strictSeparator: true })
  @Matches(TZ_REQUIRED, { message: TZ_MESSAGE })
  startsAt!: string;

  @IsOptional()
  @IsDateString({ strict: true, strictSeparator: true })
  @Matches(TZ_REQUIRED, { message: TZ_MESSAGE })
  endsAt?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  section!: string;

  @IsOptional()
  @IsEnum(['regular', 'church_feast'], {
    message: 'Event type must be either regular or church_feast',
  })
  eventType?: 'regular' | 'church_feast';
}
