import {
  ProjectSchema,
  WorkSchema,
  type Project,
  type Work,
} from '@mochi/contracts';
import type { z } from 'zod';

export type NormalizationIssue = {
  path: string;
  message: string;
};

type ClassifiedResult<T> = {
  status: 'valid' | 'incomplete' | 'conflicted';
  value: T;
  missingFields: string[];
};

type InvalidResult = {
  status: 'invalid';
  issues: NormalizationIssue[];
};

type UnsupportedVersionResult = {
  status: 'unsupported-version';
  version: number;
};

export type ProjectNormalizationResult =
  | ClassifiedResult<Project>
  | InvalidResult
  | UnsupportedVersionResult;

export type WorkNormalizationResult =
  | ClassifiedResult<Work>
  | InvalidResult
  | UnsupportedVersionResult;

type ContractRecord = Project | Work;

function compareStrings(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function sortMetadata<T extends ContractRecord>(record: T): T {
  const dependencies = [...record.dependencies].sort((left, right) =>
    compareStrings(left.targetType, right.targetType) ||
    compareStrings(left.targetId, right.targetId) ||
    compareStrings(left.relationship, right.relationship),
  );

  const sourceReferences = [...record.sourceReferences].sort((left, right) =>
    compareStrings(left.id, right.id),
  );

  const fieldAuthorities = [...record.fieldAuthorities].sort((left, right) =>
    compareStrings(left.fieldPath, right.fieldPath),
  );

  const fieldConflicts = record.fieldConflicts
    .map((conflict) => ({
      ...conflict,
      claims: [...conflict.claims].sort((left, right) =>
        compareStrings(left.sourceReferenceId, right.sourceReferenceId),
      ),
    }))
    .sort((left, right) => compareStrings(left.fieldPath, right.fieldPath));

  return {
    ...record,
    dependencies,
    sourceReferences,
    fieldAuthorities,
    fieldConflicts,
  } as T;
}

function readUnsupportedVersion(input: unknown): number | undefined {
  if (typeof input !== 'object' || input === null) {
    return undefined;
  }

  const version = (input as { schemaVersion?: unknown }).schemaVersion;
  if (typeof version === 'number' && Number.isFinite(version) && version !== 1) {
    return version;
  }

  return undefined;
}

function toStableIssues(error: z.ZodError): NormalizationIssue[] {
  return error.issues
    .map((issue) => ({
      path: issue.path.length > 0 ? issue.path.map(String).join('.') : '$',
      message: issue.message,
    }))
    .sort((left, right) =>
      compareStrings(left.path, right.path) ||
      compareStrings(left.message, right.message),
    );
}

function normalize<T extends ContractRecord>(
  input: unknown,
  schema: z.ZodType<T>,
  getMissingFields: (record: T) => string[],
): ClassifiedResult<T> | InvalidResult | UnsupportedVersionResult {
  const unsupportedVersion = readUnsupportedVersion(input);
  if (unsupportedVersion !== undefined) {
    return {
      status: 'unsupported-version',
      version: unsupportedVersion,
    };
  }

  let parsed: ReturnType<typeof schema.safeParse>;
  try {
    parsed = schema.safeParse(input);
  } catch {
    return {
      status: 'invalid',
      issues: [{ path: '$', message: 'Input could not be validated' }],
    };
  }

  if (!parsed.success) {
    return {
      status: 'invalid',
      issues: toStableIssues(parsed.error),
    };
  }

  const value = sortMetadata(parsed.data);
  const missingFields = getMissingFields(value);
  const status = value.fieldConflicts.length > 0
    ? 'conflicted'
    : missingFields.length > 0
      ? 'incomplete'
      : 'valid';

  return {
    status,
    value,
    missingFields,
  };
}

function hasNonEmptyValues(values: string[] | undefined): boolean {
  return values !== undefined && values.length > 0;
}

export function normalizeProject(
  input: unknown,
): ProjectNormalizationResult {
  return normalize(input, ProjectSchema, (project) => {
    const missingFields: string[] = [];
    if (!hasNonEmptyValues(project.goals)) {
      missingFields.push('goals');
    }
    if (!hasNonEmptyValues(project.desiredOutcomes)) {
      missingFields.push('desiredOutcomes');
    }
    return missingFields;
  });
}

export function normalizeWork(input: unknown): WorkNormalizationResult {
  return normalize(input, WorkSchema, (work) => {
    const missingFields: string[] = [];
    if (!hasNonEmptyValues(work.desiredOutcomes)) {
      missingFields.push('desiredOutcomes');
    }
    if (!hasNonEmptyValues(work.acceptanceExpectations)) {
      missingFields.push('acceptanceExpectations');
    }
    return missingFields;
  });
}
