import { z } from 'zod';

export const UlidSchema = z
  .string()
  .regex(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/);

export const UtcDateTimeSchema = z.iso.datetime({ precision: 3 });
