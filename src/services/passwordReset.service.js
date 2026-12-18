import crypto from "node:crypto";
import configObject from "../config/config.js";
import userRepository from "../repositories/user.repository.js";
import { createHash } from "../utils/password.utils.js";
import { HttpError, badRequest } from "../utils/errors.js";
import { checkNewPassword } from "../utils/userValidation.js";
import { mailEnabled, mailDevMode, sendMail } from "../utils/mailer.js";
import { reportError } from "../monitoring.js";

const { APP_URL } = configObject;

const TOKEN_TTL_MINUTES = 60;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const buildEmail = (user, link) => {
  const name = user.first_name || user.userName;
  const text = [
    `Hola ${name}:`,
    "",
    "Recibimos un pedido para restablecer la contraseña de tu cuenta de BitacorApp.",
    `Para elegir una nueva, entrá a este enlace (vale por ${TOKEN_TTL_MINUTES} minutos y se puede usar una sola vez):`,
    "",
    link,
    "",
    "Si no fuiste vos, ignorá este email: tu contraseña no cambia.",
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="es"><body style="margin:0;padding:24px;background:#f4f6fa;font-family:Arial,Helvetica,sans-serif;color:#1b2333">
  <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:12px;padding:32px">
    <p style="margin:0 0 8px;font-size:20px;font-weight:bold;color:#0b2470">BitacorApp</p>
    <p style="font-size:16px">Hola ${escapeHtml(name)}:</p>
    <p style="font-size:16px;line-height:1.5">Recibimos un pedido para restablecer la contraseña de tu cuenta.</p>
    <p style="margin:28px 0;text-align:center">
      <a href="${escapeHtml(link)}" style="background:#0b2470;color:#ffffff;text-decoration:none;padding:14px 24px;border-radius:8px;font-size:16px;font-weight:bold;display:inline-block">Elegir una nueva contraseña</a>
    </p>
    <p style="font-size:14px;line-height:1.5;color:#5b6475">El enlace vale por ${TOKEN_TTL_MINUTES} minutos y se puede usar una sola vez. Si no fuiste vos, ignorá este email: tu contraseña no cambia.</p>
    <p style="font-size:12px;line-height:1.5;color:#8a93a6;word-break:break-all">Si el botón no funciona, copiá este enlace en el navegador:<br>${escapeHtml(link)}</p>
  </div>
</body></html>`;

  return { subject: "Restablecer tu contraseña de BitacorApp", text, html };
};

class PasswordResetService {
  // Siempre responde igual exista o no el email, para no revelar quien tiene cuenta.
  // Devuelve el enlace solo en desarrollo sin proveedor de email (para pruebas).
  async requestReset(rawEmail) {
    const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
    if (!EMAIL_REGEX.test(email) || email.length > 100) {
      throw badRequest("Ingresá un email válido");
    }
    if (!mailEnabled && !mailDevMode) {
      throw new HttpError(
        503,
        "La recuperación de contraseña no está disponible en este momento. Escribinos para ayudarte."
      );
    }

    const user = await userRepository.getUserByEmailInsensitive(email);
    if (!user) return {};

    const token = crypto.randomBytes(32).toString("base64url");
    user.resetPasswordHash = hashToken(token);
    user.resetPasswordExpires = new Date(Date.now() + TOKEN_TTL_MINUTES * 60 * 1000);
    await userRepository.saveUser(user);

    // El token va en el fragmento (#): el navegador no lo manda al servidor
    // ni queda en logs de acceso o en el Referer
    const link = `${APP_URL}/reset-password#token=${token}`;
    const message = { to: user.email, ...buildEmail(user, link) };

    if (mailDevMode) {
      await sendMail(message);
      return { devResetUrl: link };
    }

    // No se espera el envio: la respuesta tarda lo mismo exista o no la cuenta
    sendMail(message).catch((error) => {
      console.error("No se pudo enviar el email de recuperación:", error.message);
      reportError(error);
    });
    return {};
  }

  async resetPassword({ token, password, password2 } = {}) {
    if (typeof token !== "string" || token.length < 20 || token.length > 200) {
      throw badRequest("El enlace no es válido. Pedí uno nuevo.");
    }
    checkNewPassword(password, password2);

    const user = await userRepository.getUserByResetHash(hashToken(token));
    if (!user || !user.resetPasswordExpires || user.resetPasswordExpires < new Date()) {
      throw badRequest("El enlace venció o ya se usó. Pedí uno nuevo.");
    }

    user.password = createHash(password);
    user.resetPasswordHash = undefined;
    user.resetPasswordExpires = undefined;
    await userRepository.saveUser(user);
    return user;
  }
}

export default new PasswordResetService();
