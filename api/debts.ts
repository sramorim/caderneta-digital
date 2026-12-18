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

interface DebtRow {
  id: number;
  customer_id: number;
  total_cents: number;
  paid_cents: number;
}

// POST /api/debts?action=create | payment | delete
export default async function handler(req: any, res: any) {
  try {
    requirePost(req);
    const store = await requireStore(req);
    const url = new URL(req.url ?? "", "https://local");
    const action = url.searchParams.get("action") ?? "";
    const body = await readBody(req);

    if (action === "create") {
      await assertDemoCapacity(store, "debts");
      const customerId = reqId(body.customerId);
      const description = optText(body.description, 120);
      const amountCents = reqMoney(body.amountCents);
      const dueDate = reqDate(body.dueDate);
      const customer = await d1("SELECT id FROM customers WHERE id = ? AND store_id = ?", [
        customerId,
        store.id,
      ]);
      if (customer.length === 0) throw new ApiError(404, "Cliente não encontrado.");
      const rows = await d1<{ id: number }>(
        "INSERT INTO debts (store_id, customer_id, description, total_cents, paid_cents, due_date, created_at) VALUES (?, ?, ?, ?, 0, ?, ?) RETURNING id",
        [store.id, customerId, description, amountCents, dueDate, Date.now()],
      );
      if (!rows[0]) throw new ApiError(500, "Não foi possível anotar o fiado.");
      sendJson(res, 201, { id: rows[0].id });
      return;
    }

    if (action === "payment") {
      const debtId = reqId(body.debtId);
      const amountCents = reqMoney(body.amountCents);
      const today = reqDate(body.today);
      const rows = await d1<DebtRow>(
        "SELECT id, customer_id, total_cents, paid_cents FROM debts WHERE id = ? AND store_id = ?",
        [debtId, store.id],
      );
      const debt = rows[0];
      if (!debt) throw new ApiError(404, "Fiado não encontrado.");
      const remaining = debt.total_cents - debt.paid_cents;
      if (remaining <= 0) throw new ApiError(400, "Esse fiado já está quitado.");
      if (amountCents > remaining) {
        throw new ApiError(400, "O pagamento é maior do que o que falta pagar.");
      }
      const customerRows = await d1<{ name: string }>(
        "SELECT name FROM customers WHERE id = ? AND store_id = ?",
        [debt.customer_id, store.id],
      );
      const customerName = customerRows[0]?.name ?? "cliente";
      await d1("UPDATE debts SET paid_cents = paid_cents + ? WHERE id = ? AND store_id = ?", [
        amountCents,
        debt.id,
        store.id,
      ]);
      await d1(
        "INSERT INTO movements (store_id, kind, amount_cents, description, customer_id, entry_date, created_at) VALUES (?, 'entrada', ?, ?, ?, ?, ?)",
        [
          store.id,
          amountCents,
          `Pagamento de fiado — ${customerName}`,
          debt.customer_id,
          today,
          Date.now(),
        ],
      );
      sendJson(res, 200, { ok: true });
      return;
    }

    if (action === "delete") {
      const id = reqId(body.id);
      await d1("DELETE FROM debts WHERE id = ? AND store_id = ?", [id, store.id]);
      sendJson(res, 200, { ok: true });
      return;
    }

    throw new ApiError(404, "Ação não encontrada.");
  } catch (err) {
    handleError(res, err);
  }
}
