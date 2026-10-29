import { IsInt, Min } from "class-validator";

export class AssignUserDistrictDto {
  @IsInt()
  @Min(1)
  districtId: number;
}