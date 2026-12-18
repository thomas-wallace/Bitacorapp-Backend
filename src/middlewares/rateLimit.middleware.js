import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import { clientIp, edgeIp } from "../utils/clientIp.js";

const FIFTEEN_MINUTES = 15 * 60 * 1000;

const limitMessage = {
  status: "error",
  message: "Demasiados intentos. Probá de nuevo en unos minutos.",
};

const HOUR = 60 * 60 * 1000;

// Claves por IP (ver utils/clientIp.js). ipKeyGenerator agrupa IPv6 por subred.
const byClient = (prefix) => (req) => `${prefix}:c:${ipKeyGenerator(clientIp(req))}`;
const byEdge = (prefix) => (req) => `${prefix}:e:${ipKeyGenerator(edgeIp(req))}`;

// Limite por usuario real + tope por IP de origen no falsificable.
// El tope frena a quien entra directo al back inventando x-vercel-forwarded-for;
// tiene que ser alto porque por la web todos llegan con pocas IPs de Vercel.
const ipLimiters = (prefix, { windowMs, perClient, perEdge }) => [
  rateLimit({
    windowMs,
    limit: perEdge,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    keyGenerator: byEdge(prefix),
    message: limitMessage,
  }),
  rateLimit({
    windowMs,
    limit: perClient,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    keyGenerator: byClient(prefix),
    message: limitMessage,
  }),
];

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
// inundar la casilla de alguien, y por IP, para no agotar la cuota de emails
// pidiendo enlaces para muchas direcciones
const forgotPerEmail = rateLimit({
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

export const forgotPasswordLimiter = [
  ...ipLimiters("forgot", { windowMs: HOUR, perClient: 10, perEdge: 100 }),
  forgotPerEmail,
];

// Uso del enlace de recuperacion: contra prueba de tokens al azar
export const resetPasswordLimiter = ipLimiters("reset", {
  windowMs: FIFTEEN_MINUTES,
  perClient: 20,
  perEdge: 200,
});

// Creacion de cuentas: frena registros automatizados sin bloquear a usuarios
// legitimos que comparten IP de Vercel
export const registerLimiter = ipLimiters("register", {
  windowMs: HOUR,
  perClient: 10,
  perEdge: 300,
});
