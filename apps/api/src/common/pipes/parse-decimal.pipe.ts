import { PipeTransform, Injectable, BadRequestException } from '@nestjs/common';
import Decimal from 'decimal.js';

@Injectable()
export class ParseDecimalPipe implements PipeTransform<string, Decimal> {
  transform(value: string): Decimal {
    if (value === undefined || value === null) {
      throw new BadRequestException('Value is required');
    }

    try {
      const decimal = new Decimal(value);
      if (decimal.isNaN() || !decimal.isFinite()) {
        throw new Error('Not a finite number');
      }
      return decimal;
    } catch {
      throw new BadRequestException(`Invalid decimal value: ${value}`);
    }
  }
}
