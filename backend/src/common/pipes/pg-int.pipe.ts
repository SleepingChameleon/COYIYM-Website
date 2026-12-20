import { BadRequestException, Injectable, PipeTransform } from "@nestjs/common";

@Injectable()
export class PgIntPipe implements PipeTransform<string, number> {
    transform(value: string): number {
        const n = Number(value);

        if (!Number.isInteger(n) || n < 1 || n > 2_147_483_647) {
            throw new BadRequestException('Invalid id.')
        }

        return n;
    }
}