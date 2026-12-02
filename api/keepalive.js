// Coachpilot – houdt de Supabase-database wakker.
// Gratis Supabase-projecten worden na 7 dagen zonder activiteit gepauzeerd.
// Vercel roept deze functie dagelijks aan (zie vercel.json → crons) en doet één kleine leesactie.
const SUPABASE_URL = process.env.SUPABASE_URL || "https://ediwujxxzpwontltomrv.supabase.co";
const ANON = process.env.SUPABASE_ANON_KEY || "sb_publishable_O6-jb04hxvuowhwYJ8-KBQ_gvseRbXq";
module.exports = async (req, res) => {
  try {
    const r = await fetch(SUPABASE_URL + "/rest/v1/docs?select=path&limit=1", { headers: { apikey: ANON, Authorization: "Bearer " + ANON } });
    res.setHeader("Cache-Control", "no-store");
    res.status(r.ok ? 200 : 502).json({ ok: r.ok, status: r.status, at: new Date().toISOString() });
  } catch (e) {
    res.status(502).json({ ok: false, error: String(e && e.message || e) });
  }
};
