import { badRequest } from "./errors.js";
import { MIN_AGE } from "../config/legal.js";

// Reglas compartidas por el registro y la edicion de perfil.
// Cada funcion devuelve el valor normalizado o lanza un 400 con un mensaje claro.

const USERNAME_REGEX = /^[a-z0-9._]{3,30}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\+?[0-9 ()-]{6,20}$/;

const asText = (value) => (typeof value === "string" ? value.trim() : "");

// "maría  JOSÉ" -> "María José"
export const cleanName = (value, label) => {
  const text = asText(value).replace(/\s+/g, " ");
  if (!text) throw badRequest(`El ${label} es obligatorio`);
  if (text.length > 50) throw badRequest(`El ${label} es demasiado largo`);
  return text
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
};

export const cleanUserName = (value) => {
  const userName = asText(value).toLowerCase();
  if (!USERNAME_REGEX.test(userName)) {
    throw badRequest(
      "El usuario debe tener entre 3 y 30 caracteres: letras, números, punto o guion bajo"
    );
  }
  return userName;
};

export const cleanEmail = (value) => {
  const email = asText(value).toLowerCase();
  if (!EMAIL_REGEX.test(email) || email.length > 100) {
    throw badRequest("Email inválido");
  }
  return email;
};

export const cleanPhone = (value) => {
  const phone = asText(value);
  if (!PHONE_REGEX.test(phone)) throw badRequest("Teléfono inválido");
  return phone;
};

export const parseBirth = (value) => {
  const birth = new Date(value);
  if (!value || isNaN(birth.getTime())) {
    throw badRequest("Fecha de nacimiento inválida");
  }
  if (birth > new Date() || birth.getFullYear() < 1900) {
    throw badRequest("Fecha de nacimiento inválida");
  }
  const minBirth = new Date();
  minBirth.setFullYear(minBirth.getFullYear() - MIN_AGE);
  if (birth > minBirth) {
    throw badRequest(`Tenés que tener al menos ${MIN_AGE} años para usar BitacorApp`);
  }
  return birth;
};

export const cleanFact = (value) => {
  const fact = asText(value);
  if (fact.length > 600) throw badRequest("El texto es demasiado largo (máx. 600)");
  return fact;
};

export const checkNewPassword = (password, confirmation) => {
  if (typeof password !== "string" || password.length < 6) {
    throw badRequest("La contraseña debe tener al menos 6 caracteres");
  }
  if (password.length > 128) throw badRequest("La contraseña es demasiado larga");
  if (confirmation !== undefined && password !== confirmation) {
    throw badRequest("Las contraseñas no coinciden");
  }
  return password;
};
