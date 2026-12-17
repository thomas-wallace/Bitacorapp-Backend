// Mapeo de tipos de barco (Español -> valor guardado en la base, en inglés)
export const boatTypesMap = {
  Velero: "Sailboat",
  Lancha: "Motorboat",
  "Barco a motor": "Motorboat",
  Catamarán: "Catamaran",
  "Barco de pesca": "Fishing Boat",
  Ferry: "Ferry",
  "Barco de carga": "Cargo Ship",
  Crucero: "Cruise Ship",
};

// Acepta tanto el nombre en español (app movil) como el valor en inglés (web)
export const toBackendBoatType = (type) => boatTypesMap[type] || type;
