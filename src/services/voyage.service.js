import voyageRepository from "../repositories/voyage.repository.js";
import userService from "./user.service.js";
import boatService from "./boat.service.js";
import {
  badRequest,
  forbidden,
  notFound,
  idOf,
  isValidId,
} from "../utils/errors.js";

// Modo en español (UI) -> valor guardado en la base
const VOYAGE_MODES = {
  Comercial: "commercial",
  Paseo: "recreational",
  Regata: "regata",
  Escuela: "research",
  Entrenamiento: "training",
  Otro: "other",
};
const VALID_MODES = Object.values(VOYAGE_MODES);

const MAX_GUESTS = 30;

// Campos que el cliente puede enviar al crear o editar (createdBy nunca viene del cliente)
const EDITABLE_FIELDS = [
  "boatId",
  "skipperId",
  "mode",
  "crewMembers",
  "guestCrew",
  "departure",
  "arrival",
  "miles",
  "fact",
];

class VoyageService {
  // Acepta el modo en español (UI) o el valor ya guardado (al editar)
  normalizeMode(inputMode) {
    if (VALID_MODES.includes(inputMode)) return inputMode;
    const mode = VOYAGE_MODES[inputMode];
    if (!mode) throw badRequest("Modo de navegación inválido");
    return mode;
  }

  parseDate(value, label) {
    const date = new Date(value);
    if (value === null || value === undefined || isNaN(date.getTime())) {
      throw badRequest(`Fecha de ${label} inválida`);
    }
    return date;
  }

  parseMiles(value) {
    const miles = Number(value);
    if (value === "" || value === null || !Number.isFinite(miles) || miles < 0) {
      throw badRequest("La distancia debe ser un número mayor o igual a 0");
    }
    return miles;
  }

  async validateCrew(crewMembers) {
    if (!Array.isArray(crewMembers)) {
      throw badRequest("Formato de tripulación inválido");
    }
    const ids = [...new Set(crewMembers.map((member) => idOf(member)))];
    if (ids.some((id) => !isValidId(id))) {
      throw badRequest("Formato de tripulación inválido");
    }
    const users = await Promise.all(ids.map((id) => userService.getUserById(id)));
    if (users.some((user) => !user)) {
      throw badRequest("Uno o más tripulantes no existen");
    }
    return ids;
  }

  parseGuests(guestCrew) {
    if (!Array.isArray(guestCrew)) {
      throw badRequest("Formato de invitados inválido");
    }
    const guests = [
      ...new Set(
        guestCrew
          .filter((guest) => typeof guest === "string")
          .map((guest) => guest.trim())
          .filter(Boolean)
      ),
    ];
    if (guests.length > MAX_GUESTS) {
      throw badRequest(`Máximo ${MAX_GUESTS} invitados por navegada`);
    }
    return guests;
  }

  async validateSkipper(skipperId) {
    if (!isValidId(skipperId)) throw badRequest("Skipper inválido");
    const skipper = await userService.getUserById(skipperId);
    if (!skipper) throw badRequest("Skipper no encontrado");
    return skipperId;
  }

  async validateBoat(boatId, userId) {
    if (!isValidId(boatId)) throw badRequest("Barco inválido");
    const boat = await boatService.getBoatById(boatId);
    if (!boat) throw badRequest("Barco no encontrado");
    if (!boatService.canUserLogVoyage(boat, userId)) {
      throw forbidden("No estás autorizado a registrar navegadas en este barco");
    }
    return boatId;
  }

  // Convierte el input del cliente en datos validos para el modelo.
  // Solo procesa los campos presentes (sirve para crear y para editar).
  async buildVoyageData(input, userId) {
    const data = {};
    const has = (field) => input[field] !== undefined;

    if (has("boatId")) data.boatId = await this.validateBoat(input.boatId, userId);
    if (has("skipperId")) data.skipper = await this.validateSkipper(input.skipperId);
    if (has("mode")) data.mode = this.normalizeMode(input.mode);
    if (has("crewMembers")) data.crewMembers = await this.validateCrew(input.crewMembers);
    if (has("guestCrew")) data.guestCrew = this.parseGuests(input.guestCrew);
    if (has("departure")) data.departure = this.parseDate(input.departure, "salida");
    if (has("arrival")) data.arrival = this.parseDate(input.arrival, "llegada");
    if (has("miles")) data.miles = this.parseMiles(input.miles);
    if (has("fact")) data.fact = typeof input.fact === "string" ? input.fact.trim() : "";

    return data;
  }

  pickEditable(input) {
    if (!input || typeof input !== "object") return {};
    return Object.fromEntries(
      EDITABLE_FIELDS.filter((field) => input[field] !== undefined).map(
        (field) => [field, input[field]]
      )
    );
  }

  checkDates(departure, arrival) {
    if (arrival <= departure) {
      throw badRequest("La hora de llegada debe ser posterior a la hora de salida");
    }
  }

  isParticipant(voyage, userId) {
    const id = idOf(userId);
    return (
      idOf(voyage.createdBy) === id ||
      idOf(voyage.skipper) === id ||
      (voyage.crewMembers || []).some((member) => idOf(member) === id)
    );
  }

  async createVoyage(input, userId) {
    const fields = this.pickEditable(input);

    for (const required of ["boatId", "mode", "departure", "arrival", "miles"]) {
      if (fields[required] === undefined || fields[required] === "") {
        throw badRequest("Faltan campos obligatorios");
      }
    }

    const data = await this.buildVoyageData(fields, userId);
    this.checkDates(data.departure, data.arrival);

    return await voyageRepository.createVoyage({
      ...data,
      skipper: data.skipper || userId,
      createdBy: userId,
    });
  }

  async getVoyageById(voyageId, userId) {
    if (!isValidId(voyageId)) throw notFound("Navegada no encontrada");
    const voyage = await voyageRepository.findByIdPopulated(voyageId);
    if (!voyage) throw notFound("Navegada no encontrada");
    if (!this.isParticipant(voyage, userId)) {
      throw forbidden("No tienes acceso a esta navegada");
    }
    return voyage;
  }

  async getVoyagesByUserId(requestedUserId, userId) {
    if (idOf(requestedUserId) !== idOf(userId)) {
      throw forbidden("Solo puedes ver tus propias navegadas");
    }
    return await voyageRepository.findByUserId(userId);
  }

  // Solo el creador puede modificar o eliminar una navegada
  async getOwnVoyage(voyageId, userId, action) {
    if (!isValidId(voyageId)) throw notFound("Navegada no encontrada");
    const voyage = await voyageRepository.findById(voyageId);
    if (!voyage) throw notFound("Navegada no encontrada");
    if (idOf(voyage.createdBy) !== idOf(userId)) {
      throw forbidden(`No tienes permiso para ${action} esta navegada`);
    }
    return voyage;
  }

  async updateVoyage(voyageId, input, userId) {
    const voyage = await this.getOwnVoyage(voyageId, userId, "modificar");

    const data = await this.buildVoyageData(this.pickEditable(input), userId);
    this.checkDates(data.departure ?? voyage.departure, data.arrival ?? voyage.arrival);

    voyage.set(data);
    return await voyageRepository.save(voyage);
  }

  async deleteVoyage(voyageId, userId) {
    await this.getOwnVoyage(voyageId, userId, "eliminar");
    await voyageRepository.delete(voyageId);
  }
}

export default new VoyageService();
