export interface StoreInfo {
  id: number;
  storeName: string;
  whatsapp: string;
  planStatus: "demo" | "active";
}

export interface Customer {
  id: number;
  name: string;
  phone: string;
  note: string;
  openCents: number;
  debtCount: number;
}

export interface Debt {
  id: number;
  customerId: number;
  customerName: string;
  customerPhone: string;
  description: string;
  totalCents: number;
  paidCents: number;
  remainingCents: number;
  dueDate: string;
  overdue: boolean;
  paid: boolean;
}

export interface Movement {
  id: number;
  kind: "entrada" | "saida";
  amountCents: number;
  description: string;
  customerId: number | null;
  customerName: string | null;
  entryDate: string;
}

export interface Overview {
  todayInCents: number;
  todayOutCents: number;
  todayBalanceCents: number;
  totalReceivableCents: number;
  overdueCount: number;
  overdueCents: number;
  customers: Customer[];
  debts: Debt[];
  movements: Movement[];
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || "Algo deu errado. Tente de novo.");
  }
  return data;
}

function post<T>(path: string, body: unknown): Promise<T> {
  return call<T>(path, { method: "POST", body: JSON.stringify(body) });
}

export const api = {
  me: () => call<{ store: StoreInfo | null }>("/api/auth"),
  register: (body: { storeName: string; whatsapp: string; password: string }) =>
    post<{ store: StoreInfo }>("/api/auth?action=register", body),
  login: (body: { whatsapp: string; password: string }) =>
    post<{ store: StoreInfo }>("/api/auth?action=login", body),
  logout: () => post<{ ok: true }>("/api/auth?action=logout", {}),

  getOverview: (today: string) => call<Overview>(`/api/overview?today=${today}`),

  addCustomer: (body: { name: string; phone: string; note: string }) =>
    post<{ id: number }>("/api/customers?action=create", body),
  updateCustomer: (body: { id: number; name: string; phone: string; note: string }) =>
    post<{ ok: true }>("/api/customers?action=update", body),
  deleteCustomer: (body: { id: number }) =>
    post<{ ok: true }>("/api/customers?action=delete", body),

  addMovement: (body: {
    kind: "entrada" | "saida";
    amountCents: number;
    description: string;
    entryDate: string;
  }) => post<{ id: number }>("/api/movements?action=create", body),
  deleteMovement: (body: { id: number }) =>
    post<{ ok: true }>("/api/movements?action=delete", body),

  addDebt: (body: {
    customerId: number;
    description: string;
    amountCents: number;
    dueDate: string;
  }) => post<{ id: number }>("/api/debts?action=create", body),
  registerPayment: (body: { debtId: number; amountCents: number; today: string }) =>
    post<{ ok: true }>("/api/debts?action=payment", body),
  deleteDebt: (body: { id: number }) => post<{ ok: true }>("/api/debts?action=delete", body),
};
