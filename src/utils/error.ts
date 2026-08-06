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
 */
export function isError(error: unknown): error is NestHttpException {
  return error instanceof NestHttpException;
}

export function isSuccess<T>(result: T | NestHttpException): result is T {
  return !isError(result);
}

export function handleAuthError<T>(
  result: T | NestHttpException,
): T | NestHttpException {
  if (isError(result) && result.getStatus() === HttpStatus.NOT_FOUND) {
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
      return error;
    }
    return new InternalServerErrorDto("errors.internal_server_error").details({
      cause: String(error),
    }) as unknown as NestHttpException;
  }
}

export type ServiceResult<T> = T | NestHttpException;

export const unwrapOrThrow = <T>(value: T): Exclude<T, NestHttpException> => {
  if (isError(value)) {
    throw value;
  }
  return value as Exclude<T, NestHttpException>;
};

export const unwrapOr = <T, F>(
  value: T,
  fallbackValue: F,
): Exclude<T | F, NestHttpException> => {
  if (isError(value)) {
    return fallbackValue as Exclude<T | F, NestHttpException>;
  }
  return value as Exclude<T | F, NestHttpException>;
};
