
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from "class-validator";

export class ReviewPostDto {
  @IsIn(["approved", "rejected"])
  decision!: "approved" | "rejected";

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;
}
