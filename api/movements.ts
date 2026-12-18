import {
  ApiError,
  assertDemoCapacity,
  d1,
  handleError,
  optText,
  readBody,
  reqDate,
  reqId,
  reqMoney,
  requirePost,
  requireStore,
  sendJson,
} from "./_lib.js";

// POST /api/movements?action=create | delete
export default async function handler(req: any, res: any) {
  try {
    requirePost(req);
    const store = await requireStore(req);
    const url = new URL(req.url ?? "", "https://local");
    const action = url.searchParams.get("action") ?? "";
    const body = await readBody(req);

    if (action === "create") {
      await assertDemoCapacity(store, "movements");
      const kind = body.kind === "entrada" || body.kind === "saida" ? body.kind : null;
      if (!kind) throw new ApiError(400, "Tipo de lançamento inválido.");
      const amountCents = reqMoney(body.amountCents);
      const description = optText(body.description, 120);
      const entryDate = reqDate(body.entryDate);
      const rows = await d1<{ id: number }>(
        "INSERT INTO movements (store_id, kind, amount_cents, description, customer_id, entry_date, created_at) VALUES (?, ?, ?, ?, NULL, ?, ?) RETURNING id",
        [store.id, kind, amountCents, description, entryDate, Date.now()],
      );
      if (!rows[0]) throw new ApiError(500, "Não foi possível salvar o lançamento.");
      sendJson(res, 201, { id: rows[0].id });
      return;
    }

    if (action === "delete") {
      const id = reqId(body.id);
      await d1("DELETE FROM movements WHERE id = ? AND store_id = ?", [id, store.id]);
      sendJson(res, 200, { ok: true });
      return;
    }

    throw new ApiError(404, "Ação não encontrada.");
  } catch (err) {
    handleError(res, err);
  }
}
