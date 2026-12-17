import mongoose from "mongoose";

// Error "esperado" con codigo HTTP y mensaje apto para mostrar al usuario
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const badRequest = (message) => new HttpError(400, message);
export const forbidden = (message = "No tienes permiso para esta acción") =>
  new HttpError(403, message);
export const notFound = (message = "Recurso no encontrado") =>
  new HttpError(404, message);

// Express 4 no captura errores de funciones async: este wrapper los pasa a next()
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

export const isValidId = (id) =>
  typeof id === "string" && mongoose.isValidObjectId(id);

// Devuelve el id como string tanto si el campo esta populado como si no
export const idOf = (value) => (value?._id ?? value)?.toString();
