import userService from "./user.service.js";
import userRepository from "../repositories/user.repository.js";
import voyageDao from "../models/DAO/voyage.dao.js";
import boatDao from "../models/DAO/boat.dao.js";
import { idOf } from "../utils/errors.js";

// Eliminacion de cuenta (derecho de supresion de datos personales).
// Orden pensado para que, si algo falla a mitad de camino, no queden
// referencias rotas visibles: el usuario se borra al final.
class AccountService {
  async deleteAccount(userId, password) {
    await userService.verifyPassword(userId, password);
    const uid = idOf(userId);

    // 1) Navegadas que registro: las compartidas se conservan para el resto
    //    de la tripulacion (pasan a otro participante); las demas se borran
    await voyageDao.transferOrDeleteCreated(uid);

    // 2) Participacion en las navegadas que quedan
    await voyageDao.removeParticipant(uid);

    // 3) Barcos que registro: se transfieren o se eliminan
    const boats = await boatDao.findByCreator(uid);
    for (const boat of boats) {
      const candidates = [
        ...(boat.owners || []).map(idOf),
        ...(boat.authorizedUsers || []).map(idOf),
      ].filter((id) => id && id !== uid);

      if (candidates.length > 0) {
        boat.createdBy = candidates[0];
        await boatDao.save(boat);
        continue;
      }

      // Nadie mas en el barco: si tiene navegadas de otros, pasa a quien registro la mas reciente
      const latest = await voyageDao.findLatestByBoat(boat._id);
      if (latest) {
        boat.createdBy = latest.createdBy;
        boat.authorizedUsers = [latest.createdBy];
        await boatDao.save(boat);
      } else {
        await boatDao.delete(boat._id);
      }
    }

    // 4) Quitarlo de propietarios/autorizados de cualquier barco
    await boatDao.removeUserFromAll(uid);

    // 5) Finalmente, el usuario
    await userRepository.deleteUser(uid);
  }
}

export default new AccountService();
