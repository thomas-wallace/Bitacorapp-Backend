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
};

if (!configObject.JWT_SECRET) {
  throw new Error("Falta la variable de entorno JWT_SECRET");
}
if (!configObject.MONGO_URI) {
  throw new Error("Falta la variable de entorno MONGO_URI");
}

export default configObject;
