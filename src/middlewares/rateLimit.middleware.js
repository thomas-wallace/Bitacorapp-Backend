import { rateLimit } from "express-rate-limit";

const FIFTEEN_MINUTES = 15 * 60 * 1000;

const limitMessage = {
  status: "error",
  message: "Demasiados intentos. Probá de nuevo en unos minutos.",
};

// Contra fuerza bruta: intentos de login por cuenta (usuario, email o telefono).
// Se limita por cuenta y no por IP porque detras del proxy de Vercel
// muchos usuarios pueden compartir IP.
export const loginLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => {
    const { userName, email, phone } = req.body || {};
    const account = [userName, email, phone]
      .map((value) => (typeof value === "string" ? value.trim().toLowerCase() : ""))
      .find(Boolean);
    return `login:${account || "sin-cuenta"}`;
  },
  message: limitMessage,
});

// Operaciones que verifican la contraseña (cambiarla, borrar la cuenta):
// limite por usuario logueado (va despues de authMiddleWare)
export const sensitiveLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => `user:${req.user?._id}`,
  message: limitMessage,
});

// Pedido de email de recuperacion: por email destino, para que no se pueda
// inundar la casilla de alguien
export const forgotPasswordLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => {
    const email = req.body?.email;
    return `forgot:${typeof email === "string" ? email.trim().toLowerCase() : "sin-email"}`;
  },
  message: limitMessage,
});

// Uso del enlace de recuperacion: por IP contra prueba de tokens al azar.
// Generoso porque detras del proxy de Vercel muchos usuarios comparten IP.
export const resetPasswordLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: limitMessage,
});

// Creacion de cuentas: limite generoso por IP para frenar registros automatizados
export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: limitMessage,
});
