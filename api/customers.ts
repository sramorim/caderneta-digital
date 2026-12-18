import {
  ApiError,
  assertDemoCapacity,
  d1,
  handleError,
  optText,
  readBody,
  reqId,
  reqText,
  requirePost,
  requireStore,
  sendJson,
} from "./_lib.js";

// POST /api/customers?action=create | update | delete
export default async function handler(req: any, res: any) {
  try {
    requirePost(req);
    const store = await requireStore(req);
    const url = new URL(req.url ?? "", "https://local");
    const action = url.searchParams.get("action") ?? "";
    const body = await readBody(req);

    if (action === "create") {
      await assertDemoCapacity(store, "customers");
      const name = reqText(body.name, 80, "Escreva o nome do cliente.");
      const phone = optText(body.phone, 20);
      const note = optText(body.note, 200);
      const rows = await d1<{ id: number }>(
        "INSERT INTO customers (store_id, name, phone, note, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id",
        [store.id, name, phone, note, Date.now()],
      );
      if (!rows[0]) throw new ApiError(500, "Não foi possível cadastrar o cliente.");
      sendJson(res, 201, { id: rows[0].id });
      return;
    }

    if (action === "update") {
      const id = reqId(body.id);
      const name = reqText(body.name, 80, "Escreva o nome do cliente.");
      const phone = optText(body.phone, 20);
      const note = optText(body.note, 200);
      await d1("UPDATE customers SET name = ?, phone = ?, note = ? WHERE id = ? AND store_id = ?", [
        name,
        phone,
        note,
        id,
        store.id,
      ]);
      sendJson(res, 200, { ok: true });
      return;
    }

    if (action === "delete") {
      const id = reqId(body.id);
      const owned = await d1("SELECT id FROM customers WHERE id = ? AND store_id = ?", [
        id,
        store.id,
      ]);
      if (owned.length === 0) throw new ApiError(404, "Cliente não encontrado.");
      const open = await d1<{ total_cents: number; paid_cents: number }>(
        "SELECT total_cents, paid_cents FROM debts WHERE customer_id = ? AND store_id = ?",
        [id, store.id],
      );
      if (open.some((d) => d.paid_cents < d.total_cents)) {
        throw new ApiError(400, "Esse cliente ainda está devendo. Quite o fiado antes de remover.");
      }
      await d1("DELETE FROM debts WHERE customer_id = ? AND store_id = ?", [id, store.id]);
      await d1("DELETE FROM customers WHERE id = ? AND store_id = ?", [id, store.id]);
      sendJson(res, 200, { ok: true });
      return;
    }

    throw new ApiError(404, "Ação não encontrada.");
  } catch (err) {
    handleError(res, err);
  }
}
