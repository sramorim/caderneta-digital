import {
  ApiError,
  d1,
  handleError,
  normalizeWhatsapp,
  readBody,
  requirePost,
  sendJson,
} from "./_lib.js";

// Ativação manual de assinatura (uso interno, protegido pela ADMIN_KEY).
// A cobrança por Pix só será ligada quando o dono liberar as vendas.
export default async function handler(req: any, res: any) {
  try {
    requirePost(req);
    const body = await readBody(req);
    const adminKey = process.env.ADMIN_KEY ?? "";
    if (!adminKey || typeof body.key !== "string" || body.key !== adminKey) {
      throw new ApiError(403, "Não autorizado.");
    }
    const whatsapp = normalizeWhatsapp(String(body.whatsapp ?? ""));
    if (!whatsapp) throw new ApiError(400, "WhatsApp inválido.");
    const rows = await d1<{ id: number }>("SELECT id FROM stores WHERE whatsapp = ?", [whatsapp]);
    if (rows.length === 0) throw new ApiError(404, "Loja não encontrada.");
    await d1("UPDATE stores SET plan_status = 'active' WHERE whatsapp = ?", [whatsapp]);
    sendJson(res, 200, { ok: true });
  } catch (err) {
    handleError(res, err);
  }
}
