import configObject from "../config/config.js";

const { IS_PROD } = configObject;

export const AUTH_COOKIE_NAME = "userCookieToken";

const ONE_DAY_MS = 1000 * 60 * 60 * 24;

// El front consume la API por el mismo dominio (proxy de Vercel en produccion,
// proxy de Vite en desarrollo), asi que la cookie es "first-party" y alcanza con lax.
const baseCookieOptions = {
  httpOnly: true,
  secure: IS_PROD,
  sameSite: "lax",
  path: "/",
};

export const setAuthCookie = (res, token) => {
  res.cookie(AUTH_COOKIE_NAME, token, {
    ...baseCookieOptions,
    maxAge: ONE_DAY_MS,
  });
};

export const clearAuthCookie = (res) => {
  res.clearCookie(AUTH_COOKIE_NAME, baseCookieOptions);
};
