import userService from "../services/user.service.js";
import { TERMS_VERSION } from "../config/legal.js";
import accountService from "../services/account.service.js";
import passwordResetService from "../services/passwordReset.service.js";
import { generateToken } from "../utils/jwt.utils.js";
import { setAuthCookie, clearAuthCookie } from "../utils/cookie.utils.js";
import { isValidId, notFound } from "../utils/errors.js";

const normalize = (word) => {
  if (typeof word !== "string") return "";
  return word.trim().toLowerCase();
};

// Datos del propio usuario que se pueden devolver al cliente (nunca el password)
const toSessionUser = (user) => ({
  _id: user._id,
  userID: user._id, // compatibilidad con clientes viejos
  userName: user.userName,
  first_name: user.first_name,
  last_name: user.last_name,
  email: user.email,
  phone: user.phone,
  birth: user.birth,
  role: user.role,
  fact: user.fact,
  // true si nunca acepto los terminos o si acepto una version anterior a la vigente
  termsPending: user.termsVersion !== TERMS_VERSION,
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

// Los metodos async se registran con asyncHandler (ver users.router.js):
// los errores van al manejador global.
class UserController {
  async register(req, res) {
    const newUser = await userService.registerUser(req.body || {});
    return startSession(res, newUser, 201);
  }

  /*/////////////////////
        LOGIN
  */ /////////////////////
  async logIn(req, res) {
    const { userName, email, phone, password } = req.body || {};

    if (typeof password !== "string" || !password) {
      return res
        .status(400)
        .json({ status: "error", message: "Faltan las credenciales" });
    }

    try {
      const user = await userService.logInUser(
        normalize(userName),
        normalize(email),
        typeof phone === "string" ? phone.trim() : "",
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
      throw error;
    }
  }

  /*/////////////////////
        CURRENT
  */ /////////////////////
  async getCurrent(req, res) {
    // Se lee de la base para devolver datos actualizados (no los del token)
    const user = await userService.getUserById(req.user._id);
    if (!user) {
      clearAuthCookie(res);
      return res
        .status(401)
        .json({ status: "error", message: "Usuario no encontrado" });
    }

    return res.status(200).json({ status: "Success", data: toSessionUser(user) });
  }

  /*/////////////////////
        PERFIL
  */ /////////////////////
  async updateProfile(req, res) {
    const user = await userService.updateProfile(req.user._id, req.body?.profileData);
    // El token incluye userName/email: se renueva para que no quede desactualizado
    return startSession(res, user, 200);
  }

  async acceptTerms(req, res) {
    const user = await userService.acceptTerms(req.user._id, req.body);
    return res.status(200).json({ status: "Success", data: toSessionUser(user) });
  }

  async changePassword(req, res) {
    await userService.changePassword(req.user._id, req.body);
    return res
      .status(200)
      .json({ status: "Success", message: "Contraseña actualizada" });
  }

  async forgotPassword(req, res) {
    const result = await passwordResetService.requestReset(req.body?.email);
    return res.status(200).json({
      status: "Success",
      message:
        "Si el email corresponde a una cuenta, te enviamos un enlace para restablecer la contraseña.",
      ...result,
    });
  }

  async resetPassword(req, res) {
    await passwordResetService.resetPassword(req.body);
    return res
      .status(200)
      .json({ status: "Success", message: "Contraseña actualizada. Ya podés iniciar sesión." });
  }

  async deleteAccount(req, res) {
    await accountService.deleteAccount(req.user._id, req.body?.password);
    clearAuthCookie(res);
    return res.status(200).json({ status: "Success", message: "Cuenta eliminada" });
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
    const users = await userService.searchUsersByUsername(req.query.username || "");
    res.status(200).json({ status: "Success", data: users });
  }

  async searchUserById(req, res) {
    const { userId } = req.params;
    const user = isValidId(userId) ? await userService.getPublicUserById(userId) : null;
    if (!user) throw notFound("Usuario no encontrado");
    res.status(200).json({ status: "Success", data: user });
  }
}

export default UserController;
