import { HttpException as NestHttpException, HttpStatus } from "@nestjs/common";
import { InternalServerErrorDto, UnauthorizedDto } from "@wrk-t/ts-exc";

/**
 * All ts-exc exceptions extend `HttpException` from `@nestjs/common`.
 *
 * We intentionally check against the shared NestJS base class rather than
 * ts-exc's own `HttpException`: the monorepo can end up with multiple
 * physical copies of `@wrk-t/ts-exc` (one per resolved peer chain), and
 * `instanceof` fails across those copies, silently turning every error
 * value into a success. The NestJS base class is a single shared instance.
 *
 * Fallback: when `instanceof` fails (duplicate `@nestjs/common` copies),
 * duck-type via the `getStatus` method present on all HttpException
 * subclasses.
 *
 * The return type is the broad `Error` — not `NestHttpException` — because
 * ts-exc DTOs carry a `#` private field (in `Exception`) that makes them
 * nominal types. TypeScript cannot structurally match a nominal type to an
 * interface, and when package duplication causes the nominal chain to
 * resolve to different physical types, `error is NestHttpException` fails
 * to narrow. `Error` is the common ancestor both chains share, so it
 * narrows correctly regardless of package resolution.
 */
export function isError(error: unknown): error is Error {
  if (error instanceof NestHttpException) return true;
  // Duck-typing fallback for monorepos with duplicate @nestjs/common copies
  return (
    error != null &&
    typeof error === "object" &&
    "getStatus" in error &&
    typeof (error as Record<string, unknown>).getStatus === "function"
  );
}

export function isSuccess<T>(result: T): result is Exclude<T, Error> {
  return !isError(result);
}

export function handleAuthError<T>(
  result: T | NestHttpException,
): T | NestHttpException {
  if (isError(result) && (result as NestHttpException).getStatus() === HttpStatus.NOT_FOUND) {
    return new UnauthorizedDto(
      "errors.email_or_password_is_wrong",
    ) as unknown as NestHttpException;
  }
  return result;
}

export async function catchToResult<T>(
  fn: () => Promise<T> | T,
  errorFactory?: (error: unknown) => NestHttpException,
): Promise<T | NestHttpException> {
  try {
    return await fn();
  } catch (error) {
    if (errorFactory) {
      return errorFactory(error);
    }
    if (isError(error)) {
      return error as unknown as NestHttpException;
    }
    return new InternalServerErrorDto("errors.internal_server_error").details({
      cause: String(error),
    }) as unknown as NestHttpException;
  }
}

export type ServiceResult<T> = T | NestHttpException;

export const unwrapOrThrow = <T>(value: T): Exclude<T, Error> => {
  if (isError(value)) {
    throw value;
  }
  return value as Exclude<T, Error>;
};

export const unwrapOr = <T, F>(
  value: T,
  fallbackValue: F,
): Exclude<T | F, Error> => {
  if (isError(value)) {
    return fallbackValue as Exclude<T | F, Error>;
  }
  return value as Exclude<T | F, Error>;
};
