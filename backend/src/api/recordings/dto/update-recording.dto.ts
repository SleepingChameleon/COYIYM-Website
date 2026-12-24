import {
  IsDateString,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class UpdateRecordingDto {
  @IsOptional()
  @IsString()
  @Matches(/\S/, { message: 'Recording title cannot be blank.' })
  @MaxLength(250)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsDateString({ strict: true, strictSeparator: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/, {
    message: 'Recording time must include a timezone.',
  })
  recordedAt?: string;
}
