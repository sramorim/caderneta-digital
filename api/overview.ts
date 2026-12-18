import { ApiError, DATE_RE, d1, handleError, requireStore, sendJson } from "./_lib.js";

interface CustomerRow {
  id: number;
  name: string;
  phone: string;
  note: string;
}
interface DebtRow {
  id: number;
  customer_id: number;
  description: string;
  total_cents: number;
  paid_cents: number;
  due_date: string;
}
interface MovementRow {
  id: number;
  kind: "entrada" | "saida";
  amount_cents: number;
  description: string;
  customer_id: number | null;
  entry_date: string;
}

export default async function handler(req: any, res: any) {
  try {
    const store = await requireStore(req);
    const url = new URL(req.url ?? "", "https://local");
    const today = url.searchParams.get("today") ?? "";
    if (!DATE_RE.test(today)) throw new ApiError(400, "Data inválida.");

    const [customerRows, debtRows, movementRows] = await Promise.all([
      d1<CustomerRow>(
        "SELECT id, name, phone, note FROM customers WHERE store_id = ? ORDER BY name ASC",
        [store.id],
      ),
      d1<DebtRow>(
        "SELECT id, customer_id, description, total_cents, paid_cents, due_date FROM debts WHERE store_id = ? ORDER BY due_date ASC",
        [store.id],
      ),
      d1<MovementRow>(
        "SELECT id, kind, amount_cents, description, customer_id, entry_date FROM movements WHERE store_id = ? ORDER BY id DESC LIMIT 60",
        [store.id],
      ),
    ]);

    const byId = new Map(customerRows.map((c) => [c.id, c]));

    const customers = customerRows.map((c) => {
      const open = debtRows.filter((d) => d.customer_id === c.id && d.paid_cents < d.total_cents);
      return {
        id: c.id,
        name: c.name,
        phone: c.phone,
        note: c.note,
        openCents: open.reduce((sum, d) => sum + (d.total_cents - d.paid_cents), 0),
        debtCount: open.length,
      };
    });

    const debts = debtRows.map((d) => {
      const customer = byId.get(d.customer_id);
      const remaining = d.total_cents - d.paid_cents;
      return {
        id: d.id,
        customerId: d.customer_id,
        customerName: customer?.name ?? "Cliente removido",
        customerPhone: customer?.phone ?? "",
        description: d.description,
        totalCents: d.total_cents,
        paidCents: d.paid_cents,
        remainingCents: remaining,
        dueDate: d.due_date,
        overdue: remaining > 0 && d.due_date < today,
        paid: remaining <= 0,
      };
    });

    const openDebts = debts.filter((d) => !d.paid);
    const overdueDebts = openDebts.filter((d) => d.overdue);
    const todayMovements = movementRows.filter((m) => m.entry_date === today);
    const todayIn = todayMovements
      .filter((m) => m.kind === "entrada")
      .reduce((sum, m) => sum + m.amount_cents, 0);
    const todayOut = todayMovements
      .filter((m) => m.kind === "saida")
      .reduce((sum, m) => sum + m.amount_cents, 0);

    sendJson(res, 200, {
      todayInCents: todayIn,
      todayOutCents: todayOut,
      todayBalanceCents: todayIn - todayOut,
      totalReceivableCents: openDebts.reduce((sum, d) => sum + d.remainingCents, 0),
      overdueCount: overdueDebts.length,
      overdueCents: overdueDebts.reduce((sum, d) => sum + d.remainingCents, 0),
      customers,
      debts,
      movements: movementRows.map((m) => ({
        id: m.id,
        kind: m.kind,
        amountCents: m.amount_cents,
        description: m.description,
        customerId: m.customer_id,
        customerName: m.customer_id != null ? (byId.get(m.customer_id)?.name ?? null) : null,
        entryDate: m.entry_date,
      })),
    });
  } catch (err) {
    handleError(res, err);
  }
}
