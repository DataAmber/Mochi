import type { SourceFailure } from './contracts.js';

export type SourceAdapterErrorCategory = SourceFailure['category'];

export interface SourceAdapterErrorOptions {
  readonly retryable: boolean;
  readonly retryAfterMs?: number;
}

export class SourceAdapterError extends Error {
  readonly category: SourceAdapterErrorCategory;
  readonly retryable: boolean;
  readonly retryAfterMs?: number;

  constructor(
    category: SourceAdapterErrorCategory,
    message: string,
    options: SourceAdapterErrorOptions,
  ) {
    super(message);
    this.name = 'SourceAdapterError';
    this.category = category;
    this.retryable = options.retryable;

    if (options.retryAfterMs !== undefined) {
      if (!Number.isSafeInteger(options.retryAfterMs) || options.retryAfterMs < 0) {
        throw new RangeError('retryAfterMs must be a non-negative safe integer.');
      }
      this.retryAfterMs = options.retryAfterMs;
    }
  }
}
