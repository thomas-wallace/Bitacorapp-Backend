import configObject from "../config/config.js";

// Envio de emails por API HTTP (Brevo o Resend). Se usa HTTP y no SMTP porque
// los servicios gratuitos de Render bloquean los puertos SMTP salientes.
const { BREVO_API_KEY, RESEND_API_KEY, MAIL_FROM, IS_PROD } = configObject;

// "BitacorApp <hola@dominio.com>" -> { name, email }
const parseFrom = (value) => {
  const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(value);
  if (match) return { name: match[1] || "BitacorApp", email: match[2] };
  return { name: "BitacorApp", email: value.trim() };
};

const providers = {
  brevo: async ({ to, subject, html, text }) => {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": BREVO_API_KEY,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender: parseFrom(MAIL_FROM),
        to: [{ email: to }],
        subject,
        htmlContent: html,
        textContent: text,
      }),
    });
    if (!res.ok) throw new Error(`Brevo respondió ${res.status}: ${await res.text()}`);
  },
  resend: async ({ to, subject, html, text }) => {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: MAIL_FROM, to: [to], subject, html, text }),
    });
    if (!res.ok) throw new Error(`Resend respondió ${res.status}: ${await res.text()}`);
  },
};

const activeProvider = BREVO_API_KEY ? "brevo" : RESEND_API_KEY ? "resend" : null;

// true si se pueden mandar emails reales
export const mailEnabled = Boolean(activeProvider && MAIL_FROM);

// En desarrollo sin proveedor el email se imprime por consola
export const mailDevMode = !mailEnabled && !IS_PROD;

if (activeProvider && !MAIL_FROM) {
  console.warn("Hay API key de emails pero falta MAIL_FROM: no se enviarán emails");
}

export const sendMail = async (message) => {
  if (mailEnabled) return providers[activeProvider](message);
  if (mailDevMode) {
    console.log(`\n[email de desarrollo] Para: ${message.to}\nAsunto: ${message.subject}\n${message.text}\n`);
    return;
  }
  throw new Error("El envío de emails no está configurado");
};
