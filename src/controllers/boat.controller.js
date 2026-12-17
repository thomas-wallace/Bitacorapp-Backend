import boatService from "../services/boat.service.js";

// El usuario sale siempre del token (req.user), nunca del body
class BoatController {
  async createBoat(req, res) {
    const newBoat = await boatService.createBoat(req.body.boatData, req.user._id);
    return res.status(201).json({ status: "Success", data: newBoat });
  }

  async getBoatsByUser(req, res) {
    const boatList = await boatService.getBoatsByUser(
      req.params.userId,
      req.user._id
    );
    return res.status(200).json({ status: "Success", data: boatList });
  }
}

export default new BoatController();
