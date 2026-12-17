import userRepository from "../repositories/user.repository.js";
import { createHash, isValidPassword } from "../utils/password.utils.js";
import { HttpError, badRequest, notFound } from "../utils/errors.js";
import { TERMS_VERSION } from "../config/legal.js";
import {
  cleanName,
  cleanUserName,
  cleanEmail,
  cleanPhone,
  parseBirth,
  cleanFact,
  checkNewPassword,
} from "../utils/userValidation.js";

const conflict = (message) => new HttpError(409, message);

class UserService {
  // Verifica que userName, email y telefono no esten usados por OTRO usuario
  async checkUnique({ userName, email, phone }, currentUserId) {
    const isOther = (user) => user && user._id.toString() !== currentUserId?.toString();

    if (userName && isOther(await userRepository.getUserByUserName(userName))) {
      throw conflict("El usuario ya se encuentra registrado");
    }
    if (email && isOther(await userRepository.getUserByEmail(email))) {
      throw conflict("El email ya se encuentra registrado");
    }
    if (phone && isOther(await userRepository.getUserByPhone(phone))) {
      throw conflict("El teléfono ya se encuentra registrado");
    }
  }

  async registerUser(input) {
    if (input.acceptTerms !== true) {
      throw badRequest("Tenés que aceptar los Términos y la Política de privacidad");
    }
    const userData = {
      first_name: cleanName(input.first_name, "nombre"),
      last_name: cleanName(input.last_name, "apellido"),
      userName: cleanUserName(input.userName),
      email: cleanEmail(input.email),
      phone: cleanPhone(input.phone),
      birth: parseBirth(input.birth),
      fact: cleanFact(input.fact),
      role: "user",
    };
    checkNewPassword(input.password, input.password2);

    await this.checkUnique(userData);

    userData.password = createHash(input.password);
    userData.termsAcceptedAt = new Date();
    userData.termsVersion = TERMS_VERSION;
    return await userRepository.createUser(userData);
  }

  async logInUser(userName, email, phone, password) {
    const selectSelector = async () => {
      if (userName !== "") {
        return await userRepository.getUserByUserName(userName);
      } else if (email !== "") {
        return await userRepository.getUserByEmail(email);
      } else if (phone !== "") {
        return await userRepository.getUserByPhone(phone);
      } else {
        throw new Error("Error al recibir credenciales");
      }
    };

    const user = await selectSelector();
    if (!user) {
      throw new Error("Usuario no encontrado");
    }
    if (!isValidPassword(password, user))
      throw new Error("Contraseña incorrecta");

    return user;
  }

  // Edicion de perfil: solo se procesan los campos presentes
  async updateProfile(userId, input) {
    if (!input || typeof input !== "object") throw badRequest("Faltan los datos del perfil");
    const user = await userRepository.getUserById(userId);
    if (!user) throw notFound("Usuario no encontrado");

    const has = (field) => input[field] !== undefined;
    const data = {};
    if (has("first_name")) data.first_name = cleanName(input.first_name, "nombre");
    if (has("last_name")) data.last_name = cleanName(input.last_name, "apellido");
    if (has("userName")) data.userName = cleanUserName(input.userName);
    if (has("email")) data.email = cleanEmail(input.email);
    if (has("phone")) data.phone = cleanPhone(input.phone);
    if (has("birth")) data.birth = parseBirth(input.birth);
    if (has("fact")) data.fact = cleanFact(input.fact);

    await this.checkUnique(data, userId);

    user.set(data);
    return await userRepository.saveUser(user);
  }

  // Aceptacion de los terminos vigentes por un usuario ya registrado.
  // version es la que vio el usuario: si no coincide con la vigente, el
  // cliente quedo desactualizado y tiene que recargar antes de aceptar.
  async acceptTerms(userId, { acceptTerms, version } = {}) {
    if (acceptTerms !== true) {
      throw badRequest("Tenés que aceptar los Términos y la Política de privacidad");
    }
    if (version !== TERMS_VERSION) {
      throw conflict("Los términos se actualizaron. Recargá la página para ver la versión vigente.");
    }
    const user = await userRepository.getUserById(userId);
    if (!user) throw notFound("Usuario no encontrado");

    if (user.termsVersion !== TERMS_VERSION) {
      user.termsAcceptedAt = new Date();
      user.termsVersion = TERMS_VERSION;
      await userRepository.saveUser(user);
    }
    return user;
  }

  async changePassword(userId, { currentPassword, newPassword, newPassword2 } = {}) {
    const user = await userRepository.getUserById(userId);
    if (!user) throw notFound("Usuario no encontrado");

    if (typeof currentPassword !== "string" || !isValidPassword(currentPassword, user)) {
      throw badRequest("La contraseña actual es incorrecta");
    }
    checkNewPassword(newPassword, newPassword2);
    if (isValidPassword(newPassword, user)) {
      throw badRequest("La nueva contraseña debe ser distinta de la actual");
    }

    user.password = createHash(newPassword);
    return await userRepository.saveUser(user);
  }

  async verifyPassword(userId, password) {
    const user = await userRepository.getUserById(userId);
    if (!user) throw notFound("Usuario no encontrado");
    if (typeof password !== "string" || !isValidPassword(password, user)) {
      throw badRequest("Contraseña incorrecta");
    }
    return user;
  }

  async getUserById(id) {
    return await userRepository.getUserById(id);
  }

  async getPublicUserById(id) {
    return await userRepository.getPublicUserById(id);
  }

  async searchUsersByUsername(userName) {
    return await userRepository.searchUsersByUsername(userName);
  }
}

export default new UserService();
