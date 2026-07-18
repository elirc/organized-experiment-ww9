/**
 * What this file does:
 * Converts application errors into explicit JSON responses so route handlers stay thin.
 * What calls it:
 * The route handlers in the src/app/api directory.
 * What it calls:
 * AppError in src/lib/errors/app-error.ts and NextResponse from next/server.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Returning different error shapes from every route, which makes client hooks and logs harder to reason about.
 */
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError } from "@/lib/errors/app-error";

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ data }, init);
}

export function fail(error: unknown) {
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          details: error.details ?? null,
        },
      },
      { status: error.statusCode },
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Request validation failed.",
          details: error.flatten(),
        },
      },
      { status: 400 },
    );
  }

  console.error(error);

  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "The server hit an unexpected error.",
      },
    },
    { status: 500 },
  );
}
