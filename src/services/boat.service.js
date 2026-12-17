import boatRepository from "../repositories/boat.repository.js";
import userService from "./user.service.js";
import { toBackendBoatType } from "../utils/boatTypes.js";
import { badRequest, forbidden, idOf, isValidId } from "../utils/errors.js";

const TEXT_FIELDS = ["boatName", "brand", "model", "flag", "photo", "fact"];

class BoatService {
  async validateUserIds(ids, label) {
    if (ids === undefined) return [];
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

  async createBoat(input, userId) {
    if (!input || typeof input !== "object") {
      throw badRequest("Faltan los datos del barco");
    }

    const data = { createdBy: userId };

    for (const field of TEXT_FIELDS) {
      if (typeof input[field] === "string" && input[field].trim() !== "") {
        data[field] = input[field].trim();
      }
    }
    if (!data.boatName) throw badRequest("El nombre del barco es obligatorio");

    if (!input.boatType) throw badRequest("El tipo de barco es obligatorio");
    data.boatType = toBackendBoatType(input.boatType);

    if (input.length !== undefined && input.length !== "") {
      const length = Number(input.length);
      if (!Number.isFinite(length) || length <= 0) {
        throw badRequest("La eslora debe ser un número mayor a 0");
      }
      data.length = length;
    }

    data.owners = await this.validateUserIds(input.owners, "propietarios");
    const authorized = await this.validateUserIds(
      input.authorizedUsers,
      "usuarios autorizados"
    );
    // Quien registra el barco siempre queda autorizado
    data.authorizedUsers = [...new Set([idOf(userId), ...authorized])];

    return await boatRepository.createBoat(data);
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
