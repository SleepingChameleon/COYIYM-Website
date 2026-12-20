import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdatePostDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(250)
  title?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  section?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  summary?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50000)
  body?: string;
}
