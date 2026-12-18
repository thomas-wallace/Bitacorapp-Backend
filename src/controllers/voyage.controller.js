import voyageService from "../services/voyage.service.js";

// El usuario sale siempre del token (req.user), nunca del body.
// Los errores se propagan al manejador global (ver error.middleware.js).
class VoyageController {
  async createVoyage(req, res) {
    const newVoyage = await voyageService.createVoyage(
      req.body.newVoyageData,
      req.user._id
    );
    res.status(201).json({
      status: "success",
      message: "Viaje creado exitosamente",
      data: newVoyage,
    });
  }

  async getVoyageById(req, res) {
    const voyage = await voyageService.getVoyageById(req.params.id, req.user._id);
    res.status(200).json({ status: "success", data: voyage });
  }

  async getVoyagesByUser(req, res) {
    const voyages = await voyageService.getVoyagesByUserId(
      req.params.userId,
      req.user._id
    );
    res.status(200).json({ status: "success", data: voyages });
  }

  async updateVoyage(req, res) {
    const updatedVoyage = await voyageService.updateVoyage(
      req.params.voyageId,
      req.body.updatedData,
      req.user._id
    );
    res.status(200).json({
      status: "success",
      message: "Viaje actualizado exitosamente",
      data: updatedVoyage,
    });
  }

  async deleteVoyage(req, res) {
    await voyageService.deleteVoyage(req.params.id, req.user._id);
    res.status(200).json({
      status: "success",
      message: "Viaje eliminado exitosamente",
    });
  }
}

export default new VoyageController();
