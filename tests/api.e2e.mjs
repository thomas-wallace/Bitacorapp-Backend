// Pruebas end-to-end de la API (auth, permisos, validaciones).
// Requiere el backend corriendo contra una base VACIA de prueba, por ejemplo:
//   MONGO_URI=mongodb://localhost:27017/bitacorapp_e2e npm run dev
//   npm run test:e2e            (o: node tests/api.e2e.mjs http://localhost:8080)
// Crea usuarios fijos (fase2_1..3): borrar la base de prueba antes de repetir.
import { TERMS_VERSION } from "../src/config/legal.js";

const BASE = process.argv[2] || "http://localhost:8080";
let pass = 0;
let fail = 0;

const req = async (method, path, { token, cookie, body, raw, headers: extra } = {}) => {
  const headers = { "Content-Type": "application/json", ...extra };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {}
  return { status: res.status, json, headers: res.headers };
};

const check = (name, cond, extra = "") => {
  if (cond) pass++;
  else fail++;
  console.log(`${cond ? "OK  " : "FAIL"} ${name}${cond ? "" : "  -> " + extra}`);
};
const expectStatus = (name, r, status) =>
  check(name, r.status === status, `${r.status} ${JSON.stringify(r.json)}`);

const register = async (n) => {
  const r = await req("POST", "/api/sessions/register", {
    body: {
      first_name: `user${n}`,
      last_name: "test",
      userName: `fase2_${n}`,
      email: `fase2_${n}@test.com`,
      phone: `09900000${n}`,
      birth: "1990-01-01",
      password: "secreto1",
      password2: "secreto1",
      acceptTerms: true,
    },
  });
  return { token: r.json.token, id: r.json.data._id, cookie: r.headers.get("set-cookie").split(";")[0] };
};

const A = await register(1);
const B = await register(2);
const C = await register(3);
const dep = "2026-11-01T10:00:00.000Z";
const arr = "2026-11-01T15:00:00.000Z";

console.log("\n-- Rutas protegidas / eliminadas");
expectStatus("voyages sin sesion -> 401", await req("GET", `/api/voyages/${A.id}`), 401);
expectStatus("boats sin sesion -> 401", await req("GET", `/api/boats/${A.id}`), 401);
expectStatus("crear navegada sin sesion -> 401", await req("POST", "/api/voyages/create", { body: { user: { _id: A.id }, newVoyageData: {} } }), 401);
expectStatus("GET /api/voyages/ (todas) eliminada -> 404", await req("GET", "/api/voyages/", { token: A.token }), 404);
expectStatus("/reg eliminada -> 404", await req("GET", "/reg"), 404);
const root = await req("GET", "/");
check("helmet activo (x-content-type-options)", root.headers.get("x-content-type-options") === "nosniff");
check("sin x-powered-by", !root.headers.get("x-powered-by"));

console.log("\n-- Barcos");
const boatRes = await req("POST", "/api/boats/create", {
  token: A.token,
  body: { user: { _id: C.id }, boatData: { boatName: "Gaviota", boatType: "Velero", owners: [], authorizedUsers: [B.id], brand: "" } },
});
expectStatus("A crea barco -> 201", boatRes, 201);
const boat = boatRes.json.data;
check("createdBy sale del token (no del body)", boat.createdBy === A.id, boat.createdBy);
const authIds = boat.authorizedUsers.map((u) => u._id);
check("A y B autorizados (con userName)", authIds.includes(A.id) && authIds.includes(B.id) && boat.authorizedUsers.every((u) => u.userName));
check("campo vacio no se guarda", boat.brand === undefined);
expectStatus("barco sin nombre -> 400", await req("POST", "/api/boats/create", { token: A.token, body: { boatData: { boatType: "Sailboat" } } }), 400);
expectStatus("barco con autorizado inexistente -> 400", await req("POST", "/api/boats/create", { token: A.token, body: { boatData: { boatName: "X", boatType: "Sailboat", authorizedUsers: ["64b000000000000000000000"] } } }), 400);
expectStatus("tipo de barco invalido -> 400", await req("POST", "/api/boats/create", { token: A.token, body: { boatData: { boatName: "X", boatType: "Submarino" } } }), 400);
const bBoats = await req("GET", `/api/boats/${B.id}`, { token: B.token });
check("B (autorizado) ve el barco", bBoats.json.data.some((b) => b._id === boat._id));
const cBoats = await req("GET", `/api/boats/${C.id}`, { token: C.token });
check("C no ve el barco", cBoats.json.data.length === 0);
expectStatus("A no puede listar barcos de B -> 403", await req("GET", `/api/boats/${B.id}`, { token: A.token }), 403);

console.log("\n-- Crear navegadas");
const base = { boatId: boat._id, mode: "Paseo", departure: dep, arrival: arr, miles: 12 };
expectStatus("C en barco ajeno -> 403", await req("POST", "/api/voyages/create", { token: C.token, body: { newVoyageData: base } }), 403);
expectStatus("faltan campos -> 400", await req("POST", "/api/voyages/create", { token: A.token, body: { newVoyageData: { boatId: boat._id } } }), 400);
expectStatus("llegada antes de salida -> 400", await req("POST", "/api/voyages/create", { token: A.token, body: { newVoyageData: { ...base, arrival: "2026-11-01T09:00:00.000Z" } } }), 400);
expectStatus("modo invalido -> 400", await req("POST", "/api/voyages/create", { token: A.token, body: { newVoyageData: { ...base, mode: "Pirata" } } }), 400);
expectStatus("tripulante inexistente -> 400", await req("POST", "/api/voyages/create", { token: A.token, body: { newVoyageData: { ...base, crewMembers: ["64b000000000000000000000"] } } }), 400);
expectStatus("tripulante con id basura -> 400", await req("POST", "/api/voyages/create", { token: A.token, body: { newVoyageData: { ...base, crewMembers: ["basura"] } } }), 400);
expectStatus("millas negativas -> 400", await req("POST", "/api/voyages/create", { token: A.token, body: { newVoyageData: { ...base, miles: -1 } } }), 400);
expectStatus("boatId inyeccion de objeto -> 400", await req("POST", "/api/voyages/create", { token: A.token, body: { newVoyageData: { ...base, boatId: { $ne: null } } } }), 400);

const created = await req("POST", "/api/voyages/create", {
  token: A.token,
  body: { user: { _id: C.id }, newVoyageData: { ...base, crewMembers: [A.id, B.id, B.id], guestCrew: ["Juan", " Juan ", ""] } },
});
expectStatus("A crea navegada valida -> 201", created, 201);
const voyage = created.json.data;
check("createdBy = A aunque el body diga C", voyage.createdBy._id === A.id, JSON.stringify(voyage.createdBy));
check("tripulacion sin duplicados", voyage.crewMembers.length === 2);
check("invitados limpiados", JSON.stringify(voyage.guestCrew) === '["Juan"]', JSON.stringify(voyage.guestCrew));
check("modo guardado en ingles", voyage.mode === "recreational");

console.log("\n-- Leer navegadas");
expectStatus("B (tripulante) ve el detalle -> 200", await req("GET", `/api/voyages/detail/${voyage._id}`, { token: B.token }), 200);
expectStatus("C (ajeno) no ve el detalle -> 403", await req("GET", `/api/voyages/detail/${voyage._id}`, { token: C.token }), 403);
expectStatus("id invalido -> 404", await req("GET", "/api/voyages/detail/123", { token: A.token }), 404);
const bList = await req("GET", `/api/voyages/${B.id}`, { token: B.token });
check("B ve la navegada en su lista", bList.json.data.some((v) => v._id === voyage._id));
expectStatus("B no puede listar las de A -> 403", await req("GET", `/api/voyages/${A.id}`, { token: B.token }), 403);
const cookieList = await req("GET", `/api/voyages/${A.id}`, { cookie: A.cookie });
expectStatus("A con cookie (web) lista sus navegadas -> 200", cookieList, 200);

console.log("\n-- Editar / eliminar");
expectStatus("B (no creador) edita -> 403", await req("PUT", `/api/voyages/${voyage._id}`, { token: B.token, body: { updatedData: { miles: 99 } } }), 403);
expectStatus("B (no creador) elimina -> 403", await req("DELETE", `/api/voyages/del/${voyage._id}`, { token: B.token }), 403);
const upd = await req("PUT", `/api/voyages/${voyage._id}`, { token: A.token, body: { updatedData: { mode: "recreational", miles: 30, createdBy: C.id } } });
expectStatus("A edita con modo ya guardado (ingles) -> 200", upd, 200);
check("millas actualizadas y createdBy intacto", upd.json?.data?.miles === 30 && upd.json?.data?.createdBy?._id === A.id);
expectStatus("A edita llegada antes de la salida guardada -> 400", await req("PUT", `/api/voyages/${voyage._id}`, { token: A.token, body: { updatedData: { arrival: "2026-10-01T00:00:00.000Z" } } }), 400);
expectStatus("A elimina -> 200", await req("DELETE", `/api/voyages/del/${voyage._id}`, { token: A.token }), 200);
expectStatus("detalle tras eliminar -> 404", await req("GET", `/api/voyages/detail/${voyage._id}`, { token: A.token }), 404);

console.log("\n-- Editar / eliminar barcos");
const owned = await req("POST", "/api/boats/create", { token: A.token, body: { boatData: { boatName: "Albatros", boatType: "Motorboat", owners: [C.id], brand: "Beneteau", fact: "nota" } } });
expectStatus("A crea barco con C propietario -> 201", owned, 201);
const ob = owned.json.data;
check("comentario (fact) guardado", ob.fact === "nota");
expectStatus("B (no propietario) edita -> 403", await req("PUT", `/api/boats/${ob._id}`, { token: B.token, body: { boatData: { boatName: "Hack" } } }), 403);
const ed = await req("PUT", `/api/boats/${ob._id}`, { token: C.token, body: { boatData: { boatName: "Albatros II", brand: "", authorizedUsers: [B.id] } } });
expectStatus("C (propietario) edita -> 200", ed, 200);
check("nombre cambiado, marca borrada, creador sigue autorizado",
  ed.json?.data?.boatName === "Albatros II" && ed.json?.data?.brand === undefined &&
  ed.json?.data?.authorizedUsers.some((u) => u._id === A.id) && ed.json?.data?.authorizedUsers.some((u) => u._id === B.id),
  JSON.stringify(ed.json?.data));
expectStatus("editar con nombre vacio -> 400", await req("PUT", `/api/boats/${ob._id}`, { token: A.token, body: { boatData: { boatName: " " } } }), 400);
expectStatus("C (propietario, no creador) elimina -> 403", await req("DELETE", `/api/boats/${ob._id}`, { token: C.token }), 403);
const withVoyage = await req("POST", "/api/voyages/create", { token: A.token, body: { newVoyageData: { ...base, boatId: ob._id } } });
expectStatus("navegada en el barco nuevo -> 201", withVoyage, 201);
expectStatus("eliminar barco con navegadas -> 409", await req("DELETE", `/api/boats/${ob._id}`, { token: A.token }), 409);
await req("DELETE", `/api/voyages/del/${withVoyage.json.data._id}`, { token: A.token });
expectStatus("A elimina barco sin navegadas -> 200", await req("DELETE", `/api/boats/${ob._id}`, { token: A.token }), 200);
expectStatus("editar barco inexistente -> 404", await req("PUT", `/api/boats/${ob._id}`, { token: A.token, body: { boatData: { boatName: "X" } } }), 404);

console.log("\n-- Errores y login");
const bad = await req("POST", "/api/sessions/login", { raw: "{malformado" });
check("JSON malformado -> 400 sin stack", bad.status === 400 && bad.json?.message === "JSON inválido", JSON.stringify(bad.json));
expectStatus("login sin password -> 400", await req("POST", "/api/sessions/login", { body: { userName: "fase2_1" } }), 400);
expectStatus("login con objeto (inyeccion) -> 400", await req("POST", "/api/sessions/login", { body: { userName: { $ne: "" }, password: "x" } }), 400);
expectStatus("telefono duplicado -> 409", await req("POST", "/api/sessions/register", { body: { first_name: "a", last_name: "b", userName: "otro", email: "otro@t.com", phone: "099000001", birth: "1990-01-01", password: "secreto1", password2: "secreto1", acceptTerms: true } }), 409);
const newUser = { first_name: "a", last_name: "b", userName: "nuevo_x", email: "nuevo_x@t.com", phone: "099111222", birth: "1990-01-01", password: "secreto1", password2: "secreto1" };
expectStatus("registro sin aceptar terminos -> 400", await req("POST", "/api/sessions/register", { body: newUser }), 400);
expectStatus("registro con acceptTerms no booleano -> 400", await req("POST", "/api/sessions/register", { body: { ...newUser, acceptTerms: "true" } }), 400);
const young = new Date();
young.setFullYear(young.getFullYear() - 10);
expectStatus("registro menor de la edad minima -> 400", await req("POST", "/api/sessions/register", { body: { ...newUser, birth: young.toISOString().slice(0, 10), acceptTerms: true } }), 400);
expectStatus("perfil con id invalido -> 404", await req("GET", "/api/sessions/search/basura", { token: A.token }), 404);

let last;
for (let i = 0; i < 11; i++) {
  last = await req("POST", "/api/sessions/login", { body: { userName: "fase2_3", password: "mal" } });
}
expectStatus("11 intentos fallidos a la misma cuenta -> 429", last, 429);
expectStatus("otra cuenta no queda bloqueada", await req("POST", "/api/sessions/login", { body: { userName: "fase2_2", password: "secreto1" } }), 200);

console.log("\n-- Perfil y contraseña");
const prof = await req("PUT", "/api/sessions/profile", { token: A.token, body: { profileData: { first_name: "  maría   JOSÉ ", userName: "Fase2_1b", fact: "Timonel" } } });
expectStatus("A edita su perfil -> 200", prof, 200);
check("nombre normalizado y token renovado", prof.json?.data?.first_name === "María José" && prof.json?.data?.userName === "fase2_1b" && prof.json?.token, JSON.stringify(prof.json?.data));
A.token = prof.json.token;
const cur = await req("GET", "/api/sessions/current", { token: A.token });
check("/current refleja el perfil nuevo", cur.json?.data?.fact === "Timonel" && cur.json?.data?.phone === "099000001");
expectStatus("usuario ya usado por otro -> 409", await req("PUT", "/api/sessions/profile", { token: A.token, body: { profileData: { userName: "fase2_2" } } }), 409);
expectStatus("email invalido -> 400", await req("PUT", "/api/sessions/profile", { token: A.token, body: { profileData: { email: "no-es-email" } } }), 400);
expectStatus("nacimiento en el futuro -> 400", await req("PUT", "/api/sessions/profile", { token: A.token, body: { profileData: { birth: "2999-01-01" } } }), 400);
expectStatus("usuario con espacios -> 400", await req("PUT", "/api/sessions/profile", { token: A.token, body: { profileData: { userName: "con espacio" } } }), 400);
expectStatus("perfil sin sesion -> 401", await req("PUT", "/api/sessions/profile", { body: { profileData: { fact: "x" } } }), 401);
expectStatus("password actual incorrecta -> 400", await req("PUT", "/api/sessions/password", { token: A.token, body: { currentPassword: "mal", newPassword: "nuevo123", newPassword2: "nuevo123" } }), 400);
expectStatus("confirmacion distinta -> 400", await req("PUT", "/api/sessions/password", { token: A.token, body: { currentPassword: "secreto1", newPassword: "nuevo123", newPassword2: "otro123" } }), 400);
expectStatus("cambio de password -> 200", await req("PUT", "/api/sessions/password", { token: A.token, body: { currentPassword: "secreto1", newPassword: "nuevo123", newPassword2: "nuevo123" } }), 200);
expectStatus("login con password nueva -> 200", await req("POST", "/api/sessions/login", { body: { userName: "fase2_1b", password: "nuevo123" } }), 200);
expectStatus("login con password vieja -> 401", await req("POST", "/api/sessions/login", { body: { userName: "fase2_1b", password: "secreto1" } }), 401);

console.log("\n-- Aceptación de términos");
const curTerms = await req("GET", "/api/sessions/current", { token: B.token });
check("usuario registrado con aceptación -> termsPending false", curTerms.json?.data?.termsPending === false, JSON.stringify(curTerms.json?.data));
expectStatus("aceptar sin acceptTerms -> 400", await req("POST", "/api/sessions/terms", { token: B.token, body: { version: TERMS_VERSION } }), 400);
expectStatus("aceptar versión vieja -> 409", await req("POST", "/api/sessions/terms", { token: B.token, body: { acceptTerms: true, version: "2000-01-01" } }), 409);
expectStatus("aceptar sin sesión -> 401", await req("POST", "/api/sessions/terms", { body: { acceptTerms: true, version: TERMS_VERSION } }), 401);
const okTerms = await req("POST", "/api/sessions/terms", { token: B.token, body: { acceptTerms: true, version: TERMS_VERSION } });
check("aceptar versión vigente -> 200 y termsPending false", okTerms.status === 200 && okTerms.json?.data?.termsPending === false, JSON.stringify(okTerms.json));

console.log("\n-- Eliminar cuenta");
const D = await register(4);
const bx = (await req("POST", "/api/boats/create", { token: D.token, body: { boatData: { boatName: "Delfin", boatType: "Sailboat", owners: [B.id] } } })).json.data;
const by = (await req("POST", "/api/boats/create", { token: D.token, body: { boatData: { boatName: "Solitario", boatType: "Sailboat" } } })).json.data;
const v1 = (await req("POST", "/api/voyages/create", { token: D.token, body: { newVoyageData: { ...base, boatId: bx._id, crewMembers: [D.id, B.id] } } })).json.data;
const vSolo = (await req("POST", "/api/voyages/create", { token: D.token, body: { newVoyageData: { ...base, boatId: by._id, crewMembers: [D.id], guestCrew: ["Invitado Sin Cuenta"] } } })).json.data;
const bw = (await req("POST", "/api/boats/create", { token: D.token, body: { boatData: { boatName: "Compartido", boatType: "Sailboat" } } })).json.data;
const v3 = (await req("POST", "/api/voyages/create", { token: D.token, body: { newVoyageData: { ...base, boatId: bw._id, crewMembers: [D.id, A.id] } } })).json.data;
const bz = (await req("POST", "/api/boats/create", { token: A.token, body: { boatData: { boatName: "Zeta", boatType: "Sailboat", authorizedUsers: [D.id] } } })).json.data;
const v2 = (await req("POST", "/api/voyages/create", { token: A.token, body: { newVoyageData: { ...base, boatId: bz._id, crewMembers: [A.id, D.id], skipperId: D.id } } })).json.data;
check("escenario creado", bx && by && bw && v1 && vSolo && v3 && bz && v2 && v2.skipper._id === D.id);
expectStatus("borrar cuenta con password incorrecta -> 400", await req("DELETE", "/api/sessions/account", { token: D.token, body: { password: "mal" } }), 400);
expectStatus("borrar cuenta -> 200", await req("DELETE", "/api/sessions/account", { token: D.token, body: { password: "secreto1" } }), 200);
expectStatus("token del usuario borrado -> 401 en /current", await req("GET", "/api/sessions/current", { token: D.token }), 401);
const v1After = await req("GET", `/api/voyages/detail/${v1._id}`, { token: B.token });
check(
  "navegada compartida se conserva y pasa al tripulante",
  v1After.status === 200 && v1After.json.data.createdBy._id === B.id && !v1After.json.data.skipper && v1After.json.data.crewMembers.every((m) => m._id !== D.id),
  JSON.stringify(v1After.json)
);
const bVoyages = (await req("GET", `/api/voyages/${B.id}`, { token: B.token })).json.data;
check("sigue en la bitacora del tripulante", bVoyages.some((v) => v._id === v1._id));
expectStatus("el nuevo responsable puede editarla", await req("PUT", `/api/voyages/${v1._id}`, { token: B.token, body: { updatedData: { fact: "Conservada" } } }), 200);
const soloAfter = await req("GET", `/api/voyages/detail/${vSolo._id}`, { token: A.token });
check("navegada sin otros usuarios (solo invitados) se borra", soloAfter.status === 404, `${soloAfter.status}`);
const bBoats2 = (await req("GET", `/api/boats/${B.id}`, { token: B.token })).json.data;
const delfin = bBoats2.find((b) => b._id === bx._id);
check("barco con otro propietario pasa a ese propietario", delfin && delfin.createdBy === B.id, JSON.stringify(delfin));
const compartido = (await req("GET", `/api/boats/${A.id}`, { token: A.token })).json.data.find((b) => b._id === bw._id);
check("barco sin propietarios pero con navegada conservada pasa a su responsable", compartido && compartido.createdBy === A.id, JSON.stringify(compartido));
const v3After = (await req("GET", `/api/voyages/detail/${v3._id}`, { token: A.token })).json.data;
check("la navegada de ese barco queda a nombre de A", v3After?.createdBy?._id === A.id);
expectStatus("barco sin nadie mas se elimina", await req("PUT", `/api/boats/${by._id}`, { token: A.token, body: { boatData: { boatName: "X" } } }), 404);
const v2After = (await req("GET", `/api/voyages/detail/${v2._id}`, { token: A.token })).json.data;
check("sale de la tripulacion ajena y el skipper queda vacio (no se atribuye a otro)", v2After.crewMembers.every((m) => m._id !== D.id) && !v2After.skipper && v2After.createdBy._id === A.id, JSON.stringify(v2After));
const zeta = (await req("GET", `/api/boats/${A.id}`, { token: A.token })).json.data.find((b) => b._id === bz._id);
check("sale de autorizados de barcos ajenos", zeta.authorizedUsers.every((u) => u._id !== D.id));
expectStatus("ya no puede loguearse", await req("POST", "/api/sessions/login", { body: { userName: "fase2_4", password: "secreto1" } }), 404);

console.log("\n-- Recuperar contraseña (requiere modo desarrollo sin proveedor de email)");
expectStatus("email invalido -> 400", await req("POST", "/api/sessions/forgot-password", { body: { email: "no-es-email" } }), 400);
const forgotNone = await req("POST", "/api/sessions/forgot-password", { body: { email: "nadie@test.com" } });
check("email inexistente responde 200 igual (no revela cuentas)", forgotNone.status === 200 && !forgotNone.json.devResetUrl, JSON.stringify(forgotNone.json));
const forgot = await req("POST", "/api/sessions/forgot-password", { body: { email: "FASE2_2@test.com" } });
check("email existente (sin importar mayusculas) -> 200 con enlace de desarrollo", forgot.status === 200 && /#token=/.test(forgot.json.devResetUrl || ""), JSON.stringify(forgot.json));
check("mismo mensaje exista o no la cuenta", forgot.json.message === forgotNone.json.message);
const resetToken = (forgot.json.devResetUrl || "").split("#token=")[1];
expectStatus("token falso -> 400", await req("POST", "/api/sessions/reset-password", { body: { token: "x".repeat(43), password: "nueva123", password2: "nueva123" } }), 400);
expectStatus("contraseñas distintas -> 400", await req("POST", "/api/sessions/reset-password", { body: { token: resetToken, password: "nueva123", password2: "otra1234" } }), 400);
expectStatus("restablecer -> 200", await req("POST", "/api/sessions/reset-password", { body: { token: resetToken, password: "nueva123", password2: "nueva123" } }), 200);
expectStatus("el enlace no se puede reusar -> 400", await req("POST", "/api/sessions/reset-password", { body: { token: resetToken, password: "otra1234", password2: "otra1234" } }), 400);
expectStatus("la contraseña vieja ya no sirve -> 401", await req("POST", "/api/sessions/login", { body: { userName: "fase2_2", password: "secreto1" } }), 401);
expectStatus("login con la nueva -> 200", await req("POST", "/api/sessions/login", { body: { userName: "fase2_2", password: "nueva123" } }), 200);
const forgot2 = await req("POST", "/api/sessions/forgot-password", { body: { email: "fase2_1@test.com" } });
const forgot3 = await req("POST", "/api/sessions/forgot-password", { body: { email: "fase2_1@test.com" } });
const firstToken = forgot2.json.devResetUrl.split("#token=")[1];
expectStatus("pedir otro enlace invalida el anterior", await req("POST", "/api/sessions/reset-password", { body: { token: firstToken, password: "nueva123", password2: "nueva123" } }), 400);
check("el ultimo enlace sigue valido", Boolean(forgot3.json.devResetUrl));

console.log("\n-- Limites por IP detras de Vercel y Cloudflare");
const badSignup = { userName: "x" };
const viaVercel = (ip) => ({ "X-Vercel-Forwarded-For": ip, "CF-Connecting-IP": "198.51.100.1" });
let lastSignup;
for (let i = 0; i < 10; i++) lastSignup = await req("POST", "/api/sessions/register", { body: badSignup, headers: viaVercel("203.0.113.7") });
check("10 registros del mismo usuario via Vercel -> no limitados", lastSignup.status === 400, String(lastSignup.status));
expectStatus("el 11 del mismo usuario -> 429", await req("POST", "/api/sessions/register", { body: badSignup, headers: viaVercel("203.0.113.7") }), 429);
expectStatus("otro usuario con la misma IP de Vercel no queda bloqueado", await req("POST", "/api/sessions/register", { body: badSignup, headers: viaVercel("203.0.113.8") }), 400);
let lastReset;
for (let i = 0; i < 200; i++) {
  lastReset = await req("POST", "/api/sessions/reset-password", { body: { token: "x" }, headers: { "X-Vercel-Forwarded-For": `10.9.${Math.floor(i / 250)}.${i % 250}`, "CF-Connecting-IP": "198.51.100.66" } });
}
check("200 intentos inventando IPs desde un mismo origen -> no limitados aun", lastReset.status === 400, String(lastReset.status));
expectStatus("el 201 desde el mismo origen real -> 429 (no sirve inventar IPs)", await req("POST", "/api/sessions/reset-password", { body: { token: "x" }, headers: { "X-Vercel-Forwarded-For": "10.99.99.99", "CF-Connecting-IP": "198.51.100.66" } }), 429);
expectStatus("otro origen sigue funcionando", await req("POST", "/api/sessions/reset-password", { body: { token: "x" }, headers: { "CF-Connecting-IP": "198.51.100.67" } }), 400);

console.log(`\n${pass} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
