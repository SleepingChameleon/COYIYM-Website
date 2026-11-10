import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class ReviewDistrictScheduleDto {
  @IsIn(['approved', 'rejected'])
  decision!: 'approved' | 'rejected';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @Matches(/\S/, {
    message: 'Comment should contain at least one non-whitespace character',
  })
  comment?: string;
}