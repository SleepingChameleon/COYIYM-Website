import { IsInt, Min, Max } from "class-validator";

export class AssignUserDistrictDto {
  @IsInt()
  @Max(2_147_483_647)
  @Min(1)
  districtId: number;
}