import { Response } from "express";
import { decode } from "jsonwebtoken";
import { env } from "../config/env";

const REFRESH_TOKEN_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 días

export function setAuthCookies(
  res: Response,
  accessToken: string,
  refreshToken: string,
): void {
  const payload = decode(accessToken);
  if (!payload || typeof payload === "string" || typeof payload.exp !== "number") {
    throw new Error("El token de acceso no tiene una fecha de expiración");
  }

  res.cookie(env.cookies.accessTokenName, accessToken, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: "strict",
    maxAge: Math.max(0, payload.exp - Math.floor(Date.now() / 1000)) * 1000,
    path: "/",
  });

  res.cookie(env.cookies.refreshTokenName, refreshToken, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: "strict",
    maxAge: REFRESH_TOKEN_MAX_AGE_MS,
    path: "/api/auth/refresh",
  });
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(env.cookies.accessTokenName, { path: "/" });
  res.clearCookie(env.cookies.refreshTokenName, { path: "/api/auth/refresh" });
}
