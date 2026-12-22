// Imite les API de l’IGN (géocodage, itinéraire), de MET Norway et une boîte d’envoi d’e-mails pour les tests.
import { createServer } from "node:http";
import { createServer as createTcp } from "node:net";

/** E-mails reçus par le faux serveur SMTP, lus par les tests sur /emails. L’adresse admin@ est refusée. */
const emails = [];
createTcp((s) => {
  let tampon = "", corps = null, a = "";
  s.on("error", () => {});
  s.write("220 test\r\n");
  s.on("data", (d) => {
    tampon += d;
    for (let i; (i = tampon.indexOf("\r\n")) >= 0; ) {
      const l = tampon.slice(0, i);
      tampon = tampon.slice(i + 2);
      if (corps !== null) {
        if (l === ".") { emails.push({ a, brut: corps }); corps = null; s.write("250 ok\r\n"); }
        else corps += l + "\n";
      } else if (/^RCPT/i.test(l)) {
        a = l.match(/<(.*?)>/)[1];
        s.write(a.startsWith("admin@") ? "550 boite inconnue\r\n" : "250 ok\r\n");
      } else if (/^DATA/i.test(l)) { corps = ""; s.write("354 go\r\n"); }
      else if (/^QUIT/i.test(l)) s.end("221 bye\r\n");
      else s.write("250 ok\r\n");
    }
  });
}).listen(3998);

createServer((req, res) => {
  const u = new URL(req.url, "http://localhost:3999");
  const json = (o, code = 200) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };

  if (u.pathname === "/emails") return json(emails);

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
      { distance: 2, attributes: { name: "" } },
      { distance: 45, attributes: { name: "N1" } },
      { distance: 15, attributes: { name: "Route des Tamarins" } },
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
