import boatRepository from "../repositories/boat.repository.js";
import voyageRepository from "../repositories/voyage.repository.js";
import userService from "./user.service.js";
import { toBackendBoatType } from "../utils/boatTypes.js";
import {
  HttpError,
  badRequest,
  forbidden,
  notFound,
  idOf,
  isValidId,
} from "../utils/errors.js";

const TEXT_FIELDS = ["boatName", "brand", "model", "flag", "photo", "fact"];

class BoatService {
  async validateUserIds(ids, label) {
    if (!Array.isArray(ids)) throw badRequest(`Formato de ${label} inválido`);
    const unique = [...new Set(ids.map((id) => idOf(id)))];
    if (unique.some((id) => !isValidId(id))) {
      throw badRequest(`Formato de ${label} inválido`);
    }
    const users = await Promise.all(unique.map((id) => userService.getUserById(id)));
    if (users.some((user) => !user)) {
      throw badRequest(`Uno o más ${label} no existen`);
    }
    return unique;
  }

  // Convierte el input del cliente en datos validos para el modelo.
  // Solo procesa los campos presentes (sirve para crear y para editar).
  // Un texto vacio en edicion borra el campo (salvo el nombre, que es obligatorio).
  async buildBoatData(input) {
    if (!input || typeof input !== "object") {
      throw badRequest("Faltan los datos del barco");
    }
    const data = {};
    const unset = [];
    const has = (field) => input[field] !== undefined;

    for (const field of TEXT_FIELDS) {
      if (!has(field)) continue;
      const value = typeof input[field] === "string" ? input[field].trim() : "";
      if (value) data[field] = value;
      else unset.push(field);
    }
    if (unset.includes("boatName")) {
      throw badRequest("El nombre del barco es obligatorio");
    }

    if (has("boatType")) {
      if (!input.boatType) throw badRequest("El tipo de barco es obligatorio");
      data.boatType = toBackendBoatType(input.boatType);
    }

    if (has("length")) {
      if (input.length === "" || input.length === null) {
        unset.push("length");
      } else {
        const length = Number(input.length);
        if (!Number.isFinite(length) || length <= 0) {
          throw badRequest("La eslora debe ser un número mayor a 0");
        }
        data.length = length;
      }
    }

    if (has("owners")) {
      data.owners = await this.validateUserIds(input.owners, "propietarios");
    }
    if (has("authorizedUsers")) {
      data.authorizedUsers = await this.validateUserIds(
        input.authorizedUsers,
        "usuarios autorizados"
      );
    }

    return { data, unset };
  }

  async createBoat(input, userId) {
    const { data } = await this.buildBoatData(input);
    if (!data.boatName) throw badRequest("El nombre del barco es obligatorio");
    if (!data.boatType) throw badRequest("El tipo de barco es obligatorio");

    // Quien registra el barco siempre queda autorizado
    data.authorizedUsers = [
      ...new Set([idOf(userId), ...(data.authorizedUsers || [])]),
    ];
    data.owners = data.owners || [];

    return await boatRepository.createBoat({ ...data, createdBy: userId });
  }

  async getBoatById(boatId) {
    return await boatRepository.getBoatById(boatId);
  }

  async getBoatsByUser(requestedUserId, userId) {
    if (idOf(requestedUserId) !== idOf(userId)) {
      throw forbidden("Solo puedes ver tus propios barcos");
    }
    return await boatRepository.getBoatsByUser(userId);
  }

  async getExistingBoat(boatId) {
    if (!isValidId(boatId)) throw notFound("Barco no encontrado");
    const boat = await boatRepository.getBoatById(boatId);
    if (!boat) throw notFound("Barco no encontrado");
    return boat;
  }

  // Puede editar quien creo el barco o un propietario
  canEditBoat(boat, userId) {
    const id = idOf(userId);
    return (
      idOf(boat.createdBy) === id ||
      (boat.owners || []).some((owner) => idOf(owner) === id)
    );
  }

  async updateBoat(boatId, input, userId) {
    const boat = await this.getExistingBoat(boatId);
    if (!this.canEditBoat(boat, userId)) {
      throw forbidden("Solo el creador o un propietario puede editar el barco");
    }

    const { data, unset } = await this.buildBoatData(input);
    if (data.authorizedUsers) {
      // El creador del barco nunca pierde la autorizacion
      data.authorizedUsers = [
        ...new Set([idOf(boat.createdBy), ...data.authorizedUsers]),
      ];
    }

    boat.set(data);
    for (const field of unset) boat.set(field, undefined);
    return await boatRepository.save(boat);
  }

  async deleteBoat(boatId, userId) {
    const boat = await this.getExistingBoat(boatId);
    if (idOf(boat.createdBy) !== idOf(userId)) {
      throw forbidden("Solo quien registró el barco puede eliminarlo");
    }
    const voyages = await voyageRepository.countByBoat(boatId);
    if (voyages > 0) {
      throw new HttpError(
        409,
        `No se puede eliminar: el barco tiene ${voyages} navegada(s) registrada(s)`
      );
    }
    await boatRepository.delete(boatId);
  }

  // Puede registrar navegadas quien creo el barco, un propietario o un autorizado
  canUserLogVoyage(boat, userId) {
    const id = idOf(userId);
    return (
      idOf(boat.createdBy) === id ||
      (boat.owners || []).some((owner) => idOf(owner) === id) ||
      (boat.authorizedUsers || []).some((user) => idOf(user) === id)
    );
  }
}

export default new BoatService();
