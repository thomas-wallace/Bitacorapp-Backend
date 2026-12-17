import mongoose from "mongoose";
import { HttpError } from "../utils/errors.js";
import { reportError } from "../monitoring.js";

export const routeNotFound = (req, res) => {
  res.status(404).json({ status: "error", message: "Ruta no encontrada" });
};

// Manejador global: los errores esperados se devuelven tal cual,
// el resto se loguea y se responde con un mensaje generico (sin detalles internos)
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ status: "error", message: err.message });
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const message = Object.values(err.errors)
      .map((e) => e.message)
      .join(". ");
    return res.status(400).json({ status: "error", message });
  }

  if (err instanceof mongoose.Error.CastError) {
    return res
      .status(400)
      .json({ status: "error", message: "Identificador inválido" });
  }

  if (err?.code === 11000) {
    return res.status(409).json({
      status: "error",
      message: "Ya existe un registro con esos datos",
    });
  }

  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ status: "error", message: "JSON inválido" });
  }

  console.error("Error no controlado:", err);
  reportError(err, req);
  return res
    .status(500)
    .json({ status: "error", message: "Error interno del servidor" });
};
