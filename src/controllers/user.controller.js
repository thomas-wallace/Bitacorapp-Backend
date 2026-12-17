import userService from "../services/user.service.js";
import { generateToken } from "../utils/jwt.utils.js";
import { setAuthCookie, clearAuthCookie } from "../utils/cookie.utils.js";
import { isValidId } from "../utils/errors.js";

const normalize = (word) => {
  if (typeof word !== "string") return "";
  const lower = word.trim().toLowerCase();
  return lower;
};
const firstLetterUpper = (word) => {
  const normalized = normalize(word);
  if (!normalized) return "";
  const result = normalized[0].toUpperCase() + normalized.slice(1);
  return result;
};

// Datos del usuario que se pueden devolver al cliente (nunca el password)
const toSessionUser = (user) => ({
  _id: user._id,
  userID: user._id, // compatibilidad con clientes viejos
  userName: user.userName,
  first_name: user.first_name,
  last_name: user.last_name,
  email: user.email,
  role: user.role,
  fact: user.fact,
});

// Deja la sesion iniciada: cookie httpOnly para la web y token en el body para la app movil
const startSession = (res, user, status) => {
  const token = generateToken(user);
  setAuthCookie(res, token);
  return res.status(status).json({
    status: "Success",
    token,
    data: toSessionUser(user),
  });
};

class UserController {
  async register(req, res) {
    const {
      first_name,
      last_name,
      userName,
      email,
      phone,
      birth,
      password,
      password2,
      fact,
    } = req.body;

    if (!first_name || !last_name || !userName || !email || !phone || !birth) {
      return res
        .status(400)
        .json({ status: "error", message: "Faltan campos obligatorios" });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({
        status: "error",
        message: "La contraseña debe tener al menos 6 caracteres",
      });
    }
    if (typeof password !== "string" || password !== password2) {
      return res
        .status(400)
        .json({ status: "error", message: "Las contraseñas no coinciden" });
    }

    try {
      const newUser = await userService.registerUser({
        first_name: firstLetterUpper(first_name),
        last_name: firstLetterUpper(last_name),
        userName: normalize(userName),
        email: normalize(email),
        phone: normalize(String(phone)),
        birth,
        password,
        fact: fact || "",
        role: "user",
      });

      return startSession(res, newUser, 201);
    } catch (error) {
      return res.status(400).json({
        status: "error",
        message: error.message,
      });
    }
  }

  /*/////////////////////
        LOGIN
  */ /////////////////////
  async logIn(req, res) {
    const { userName, email, phone, password } = req.body;

    if (typeof password !== "string" || !password) {
      return res
        .status(400)
        .json({ status: "error", message: "Faltan las credenciales" });
    }

    try {
      const user = await userService.logInUser(
        normalize(userName),
        normalize(email),
        normalize(phone),
        password
      );

      return startSession(res, user, 200);
    } catch (error) {
      if (error.message === "Contraseña incorrecta")
        return res
          .status(401)
          .json({ status: "error", message: "Contraseña incorrecta" });
      if (error.message === "Usuario no encontrado")
        return res
          .status(404)
          .json({ status: "error", message: "Usuario no encontrado" });
      if (error.message === "Error al recibir credenciales")
        return res
          .status(400)
          .json({ status: "error", message: "Faltan las credenciales" });

      console.error("Error en login:", error);
      return res.status(500).json({
        status: "error",
        message: "Error interno del servidor",
      });
    }
  }

  /*/////////////////////
        CURRENT
  */ /////////////////////
  async getCurrent(req, res) {
    try {
      // Se lee de la base para devolver datos actualizados (no los del token)
      const user = await userService.getUserById(req.user._id);
      if (!user) {
        clearAuthCookie(res);
        return res
          .status(401)
          .json({ status: "error", message: "Usuario no encontrado" });
      }

      return res.status(200).json({
        status: "Success",
        data: toSessionUser(user),
      });
    } catch (error) {
      console.error("Error en current:", error);
      return res.status(500).json({
        status: "Error",
        message: "Error getting current session",
      });
    }
  }

  /*/////////////////////
        LOGOUT
  */ /////////////////////
  async logOut(req, res) {
    clearAuthCookie(res);

    return res.status(200).json({
      status: "Success",
      message: "Logged out successfully",
    });
  }

  async searchUsers(req, res) {
    try {
      const userName = req.query.username || "";

      const users = await userService.searchUsersByUsername(userName);

      res.status(200).json({
        status: "Success",
        data: users,
      });
    } catch (error) {
      console.error("Error buscando usuarios:", error);

      res.status(500).json({
        status: "error",
        message: "Error al buscar usuarios",
      });
    }
  }

  async searchUserById(req, res) {
    try {
      const { userId } = req.params;
      if (!isValidId(userId)) {
        return res
          .status(404)
          .json({ status: "error", message: "Usuario no encontrado" });
      }

      const user = await userService.getPublicUserById(userId);
      if (!user) {
        return res
          .status(404)
          .json({ status: "error", message: "Usuario no encontrado" });
      }

      res.status(200).json({
        status: "Success",
        data: user,
      });
    } catch (error) {
      console.error("Error buscando usuario:", error);

      res.status(500).json({
        status: "error",
        message: "Error al buscar el usuario",
      });
    }
  }
}

export default UserController;
