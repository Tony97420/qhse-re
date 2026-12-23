// Imite les API de l’IGN (géocodage, itinéraire), de MET Norway et une boîte d’envoi d’e-mails pour les tests.
import { createServer } from "node:http";
import { deflateRawSync } from "node:zlib";

/** Archive ZIP à un seul fichier, comme le flux outre-mer de Météo-France (sans contrôle CRC). */
function zip(nom, texte) {
  const n = Buffer.from(nom), c = deflateRawSync(texte);
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(c.length, 18); local.writeUInt16LE(n.length, 26);
  const cd = Buffer.alloc(46); cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(8, 10); cd.writeUInt32LE(c.length, 20); cd.writeUInt16LE(n.length, 28);
  const fin = Buffer.alloc(22); fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(1, 8); fin.writeUInt16LE(1, 10); fin.writeUInt32LE(46 + n.length, 12); fin.writeUInt32LE(30 + n.length + c.length, 16);
  return Buffer.concat([local, n, c, cd, n, fin]);
}

/** Nord et Est en vigilance jaune fortes pluies et orages, le reste en vert. */
function vigilance() {
  const domaine = (id, pluie) => ({ domain_id: id, max_color_id: pluie, phenomenon_items: [{ phenomenon_id: "1", phenomenon_max_color_id: 1 }, { phenomenon_id: "12", phenomenon_max_color_id: pluie }, { phenomenon_id: "10", phenomenon_max_color_id: -1 }] });
  const iso = (h) => new Date(Date.now() + h * 3.6e6).toISOString();
  return { product: { update_time: iso(-1), periods: [{ begin_validity_time: iso(-1), end_validity_time: iso(48), timelaps: { domain_ids: [
    domaine("VIGI974", 2), domaine("VIGI974-11", 2), domaine("VIGI974-12", 2), domaine("VIGI974-13", 1), domaine("VIGI974-14", 1), domaine("VIGI974-15", 1),
  ] } }] } };
}
import { createServer as createTcp } from "node:net";

/** E-mails reçus par le faux serveur SMTP, lus par les tests sur /emails. L’adresse admin@ est refusée. */
const emails = [];
const envois = [];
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

  // Notifications : chaque envoi est gardé, une adresse « /push/perime » imite un appareil désinscrit.
  if (req.method === "POST" && u.pathname.startsWith("/push/")) {
    const morceaux = [];
    req.on("data", (d) => morceaux.push(d));
    return req.on("end", () => {
      const corps = Buffer.concat(morceaux);
      if (u.pathname === "/push/perime") return json({}, 410);
      envois.push({ vers: u.pathname, corps: corps.toString("base64") });
      json({}, 201);
    });
  }
  if (u.pathname === "/envois") return json(envois);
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

  if (u.pathname === "/vigilance") {
    if (req.headers.apikey !== "cle-de-test") return json({}, 401);
    return res.end(zip("CDPV95FMEE_.json", JSON.stringify(vigilance())));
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
