import {
  IsDateString,
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateVisitationRequestDto {
  @IsString()
  @Matches(/\S/, { message: 'Full name is required.' })
  @MaxLength(150)
  fullName!: string;

  @IsString()
  @Matches(/\S/, { message: 'Phone number is required.' })
  @MaxLength(40)
  phone!: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @IsOptional()
  @IsDateString({ strict: true, strictSeparator: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/, {
    message: 'Preferred time must include a timezone.',
  })
  preferredAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  message?: string;
}