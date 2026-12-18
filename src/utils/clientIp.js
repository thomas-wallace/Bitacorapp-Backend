// IP del cliente detras de los proxies de produccion.
//
// Cadena medida en Render (diciembre 2026):
//   web:          navegador -> Vercel (rewrite /api) -> Cloudflare -> proxy de Render -> app
//   app / curl:   cliente                            -> Cloudflare -> proxy de Render -> app
//
// - req.ip (trust proxy 1) es siempre el proxy interno de Render: no sirve.
// - cf-connecting-ip lo pone Cloudflare con la IP que se le conecto y no se puede
//   falsificar. Por la web es la IP de salida de Vercel (compartida por muchos
//   usuarios); directo, es la del cliente.
// - x-vercel-forwarded-for lo pone Vercel con la IP real del navegador (pisa lo que
//   mande el cliente). Pero quien entra directo a Render puede inventarlo.
//
// Por eso hay dos claves: clientIp (el usuario real, puede ser inventado si se entra
// directo) y edgeIp (no falsificable, pero compartida detras de Vercel). Los limites
// por usuario usan clientIp y llevan encima un tope mas alto por edgeIp.

const firstIp = (value) => {
  if (typeof value !== "string") return "";
  return value.split(",")[0].trim();
};

export const edgeIp = (req) => firstIp(req.headers["cf-connecting-ip"]) || req.ip || "desconocida";

export const clientIp = (req) => firstIp(req.headers["x-vercel-forwarded-for"]) || edgeIp(req);
