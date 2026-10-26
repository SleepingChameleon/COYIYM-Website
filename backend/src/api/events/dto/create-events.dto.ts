
import {
  IsDateString,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from "class-validator";

export class CreateEventDto {
  @IsString()
  @MinLength(3)
  @MaxLength(250)
  @Matches(/\S/, { message: 'Title should contain at least one non-whitespace character'})
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  location?: string;

  @IsDateString()
  startsAt!: string;

  @IsOptional()
  @IsDateString()
  endsAt?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  section!: string;
}
