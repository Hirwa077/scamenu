import type { NextFunction, Request, Response } from "express";
import { ZodError, type ZodType } from "zod";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const forbidden = () => new HttpError(403, "You don't have permission to do this, or your business is not active.");
export const notFound = (what = "That") => new HttpError(404, `${what} was not found.`);

export function parse<T>(schema: ZodType<T>, data: unknown): T {
  const res = schema.safeParse(data);
  if (res.success) return res.data;
  const issue = res.error.issues[0];
  const where = issue?.path.length ? `${issue.path.join(".")}: ` : "";
  throw new HttpError(400, `${where}${issue?.message ?? "Invalid input"}`);
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message });
  if (err instanceof ZodError) return void res.status(400).json({ error: err.issues[0]?.message ?? "Invalid input" });
  const e = err as { type?: string; status?: number; code?: string; message?: string };
  if (e.type === "entity.parse.failed") return void res.status(400).json({ error: "The request could not be read." });
  if (e.type === "entity.too.large") return void res.status(413).json({ error: "The request is too large." });
  if (e.code === "LIMIT_FILE_SIZE") return void res.status(413).json({ error: "Photos must be smaller than 5 MB." });
  if (e.code === "ER_DUP_ENTRY") return void res.status(409).json({ error: "That already exists." });
  if (e.code === "ER_ROW_IS_REFERENCED_2") return void res.status(409).json({ error: "This is still in use and cannot be removed." });
  console.error(err);
  res.status(500).json({ error: "Something went wrong on our side. Please try again." });
}
