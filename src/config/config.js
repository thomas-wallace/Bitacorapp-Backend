import dotenv from "dotenv";
import program from "../utils/commander.js";

const { mode } = program.opts();

dotenv.config({
  path: mode === "prod" ? "./.env.prod" : "./.env.dev",
});

// FRONT_URL admite varias URLs separadas por coma (ej: produccion + preview)
const parseOrigins = (value) =>
  (value || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

const configObject = {
  MODE: mode,
  IS_PROD: mode === "prod",
  MONGO_URI: process.env.MONGO_URI,
  PORT: process.env.PORT || 8080,
  JWT_SECRET: process.env.JWT_SECRET,
  FRONT_URLS: parseOrigins(process.env.FRONT_URL),
  // Opcional: si falta, no se reportan errores a Sentry
  SENTRY_DSN: process.env.SENTRY_DSN || "",
  // Envio de emails (recuperar contraseña). Opcional: sin proveedor, en
  // desarrollo el email se muestra por consola y en produccion se rechaza.
  BREVO_API_KEY: process.env.BREVO_API_KEY || "",
  RESEND_API_KEY: process.env.RESEND_API_KEY || "",
  // Remitente, ej: "BitacorApp <bitacorapp@gmail.com>" (verificado en el proveedor)
  MAIL_FROM: process.env.MAIL_FROM || "",
};

// URL publica de la web, para armar los enlaces de los emails
configObject.APP_URL = (
  process.env.APP_URL ||
  configObject.FRONT_URLS.find((origin) => origin.startsWith("http")) ||
  "http://localhost:5173"
).replace(/\/+$/, "");

if (!configObject.JWT_SECRET) {
  throw new Error("Falta la variable de entorno JWT_SECRET");
}
if (!configObject.MONGO_URI) {
  throw new Error("Falta la variable de entorno MONGO_URI");
}

export default configObject;
