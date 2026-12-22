// Imite les API de l’IGN (géocodage, itinéraire) et de MET Norway pour les tests.
import { createServer } from "node:http";

createServer((req, res) => {
  const u = new URL(req.url, "http://localhost:3999");
  const json = (o, code = 200) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };

  // Un résultat en métropole d’abord : l’application doit l’écarter.
  if (u.pathname === "/geocodage/search")
    return json({ features: [
      { geometry: { coordinates: [2.35, 48.94] }, properties: { score: 0.9, city: "Saint-Denis", citycode: "93066" } },
      { geometry: { coordinates: [55.4504, -20.8823] }, properties: { score: 0.8, city: "Saint-Denis", citycode: "97411" } },
    ] });

  if (u.pathname === "/navigation/itineraire") {
    const a = u.searchParams.get("start").split(",").map(Number);
    const b = u.searchParams.get("end").split(",").map(Number);
    if (b[1] === -21.1342) return json({ message: "panne" }, 500); // Cilaos : service en panne
    const coordinates = Array.from({ length: 10 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / 9, a[1] + ((b[1] - a[1]) * i) / 9]);
    return json({ distance: 62.4, duration: 58, geometry: { type: "LineString", coordinates }, portions: [{ steps: [
      { distance: 2, attributes: { name: { cpx_numero: "" } } },
      { distance: 45, attributes: { name: { cpx_numero: "N1" } } },
      { distance: 15, attributes: { name: { cpx_numero: "N2" } } },
    ] }] });
  }

  if (u.pathname === "/meteo/compact") {
    const lat = Number(u.searchParams.get("lat"));
    if (lat === -21.38) return json({}, 503); // Saint-Joseph : météo en panne
    const sud = lat < -21.3; // Orage dans le Sud, beau temps ailleurs
    const h0 = Math.floor(Date.now() / 3.6e6) * 3.6e6;
    return json({ properties: { meta: { updated_at: new Date(h0).toISOString() }, timeseries: Array.from({ length: 60 }, (_, i) => ({
      time: new Date(h0 + i * 3.6e6).toISOString(),
      data: {
        instant: { details: { air_temperature: sud ? 24.6 : 29.2, wind_speed: sud ? 12.5 : 4 } },
        next_1_hours: { summary: { symbol_code: sud ? "heavyrainandthunder" : "fair_day" }, details: { precipitation_amount: sud ? 9.4 : 0 } },
      },
    })) } });
  }
  json({ ok: true });
}).listen(3999);
