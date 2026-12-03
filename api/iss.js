export default async function handler(req, res) {
  const url = "https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE";

  try {
    const upstream = await fetch(url, {
      headers: { "User-Agent": "NEBRA-Sky-Almanac/1.0" },
    });

    if (!upstream.ok) {
      throw new Error(`CelesTrak responded with ${upstream.status}`);
    }

    const text = await upstream.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const line1 = lines.find((l) => l.startsWith("1 "));
    const line2 = lines.find((l) => l.startsWith("2 "));

    if (!line1 || !line2) {
      throw new Error("Invalid TLE payload from CelesTrak");
    }

    res.setHeader("Cache-Control", "s-maxage=21600, stale-while-revalidate=3600");
    return res.status(200).json({
      name: lines[0] || "ISS (ZARYA)",
      line1,
      line2,
      fetchedAt: new Date().toISOString(),
      source: "celestrak",
    });
  } catch (err) {
    return res.status(502).json({
      error: "Unable to fetch live ISS orbital elements",
      detail: err.message,
    });
  }
}
