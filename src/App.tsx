import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpenText,
  CalendarClock,
  Check,
  ChevronDown,
  CircleAlert,
  CircleArrowDown,
  CircleArrowUp,
  CreditCard,
  LogOut,
  MessageCircle,
  NotebookPen,
  Pencil,
  Plus,
  Store,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  api,
  type Customer,
  type Debt,
  type Movement,
  type Overview,
  type StoreInfo,
} from "./api";

type Sheet =
  | { type: "entrada" }
  | { type: "saida" }
  | { type: "cliente-novo" }
  | { type: "cliente-editar"; customer: Customer }
  | { type: "fiado"; customerId?: number }
  | { type: "pagamento"; debt: Debt }
  | { type: "assinatura" }
  | null;

type Tab = "fiado" | "caixa" | "como-funciona";

function todayStr(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function plusDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function fmtDate(iso: string): string {
  const [y = "", m = "", d = ""] = iso.split("-");
  return `${d}/${m}/${y}`;
}

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
function fmtMoney(cents: number): string {
  return brl.format(cents / 100);
}

/** "48,50" / "48.50" / "1.200,00" -> centavos. Null se não der pra entender. */
function parseMoney(raw: string): number | null {
  const s = raw.replace(/[^\d.,]/g, "");
  if (!s) return null;
  let normalized: string;
  if (s.includes(",")) {
    normalized = s.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    normalized = s.replace(/\./g, "");
  } else {
    normalized = s;
  }
  const value = Number(normalized);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100);
}

function digitsOnly(phone: string): string {
  return phone.replace(/\D/g, "");
}

function whatsappUrl(phone: string, message: string): string | null {
  const digits = digitsOnly(phone);
  if (digits.length < 10) return null;
  const full = digits.startsWith("55") ? digits : `55${digits}`;
  return `https://wa.me/${full}?text=${encodeURIComponent(message)}`;
}

function chargeMessage(customerName: string, debts: Debt[]): string {
  const first = customerName.trim().split(" ")[0] ?? customerName;
  const lines = debts.map((d) => {
    const what = d.description.trim() ? d.description.trim() : "Fiado";
    return `• ${what}: ${fmtMoney(d.remainingCents)} (venceu ${fmtDate(d.dueDate)})`;
  });
  const total = debts.reduce((sum, d) => sum + d.remainingCents, 0);
  return `Olá, ${first}! Tudo bem? Passando pra lembrar do fiado aqui da loja:\n${lines.join("\n")}\nTotal: ${fmtMoney(total)}\nQuando puder passar aqui ou mandar um Pix, agradeço!`;
}

/* ================= Entrada (login / cadastro) ================= */

export function App() {
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.me() });

  if (me.isPending) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
        <img src="/icon.svg" alt="" className="h-20 w-20 rounded-[22px] shadow-[var(--shadow-pop)]" />
        <p className="mt-4 text-xl font-bold">Caderneta Digital</p>
        <p className="mt-1 text-[var(--dim)]">Carregando…</p>
      </div>
    );
  }
  if (me.isError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
        <p className="text-lg font-semibold">Não consegui abrir sua caderneta.</p>
        <p className="mt-1 text-[var(--dim)]">Confira sua internet e tente de novo.</p>
        <button
          type="button"
          className="press mt-4 rounded-full bg-[var(--accent)] px-5 py-2.5 font-semibold text-[var(--on-accent)]"
          onClick={() => me.refetch()}
        >
          Tentar de novo
        </button>
      </div>
    );
  }
  const store = me.data?.store ?? null;
  if (!store) return <AuthScreen />;
  return <StoreApp store={store} />;
}

function AuthScreen() {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"criar" | "entrar">("criar");
  const [storeName, setStoreName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const auth = useMutation({
    mutationFn: async () =>
      mode === "criar"
        ? await api.register({ storeName: storeName.trim(), whatsapp: whatsapp.trim(), password })
        : await api.login({ whatsapp: whatsapp.trim(), password }),
    onSuccess: (data) => {
      queryClient.setQueryData(["me"], { store: data.store });
    },
    onError: (e: Error) => setError(e.message),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === "criar" && storeName.trim().length < 2) {
      setError("Escreva o nome da sua loja.");
      return;
    }
    if (digitsOnly(whatsapp).length < 10) {
      setError("Escreva seu WhatsApp com DDD, por exemplo 47 99999-1234.");
      return;
    }
    if (password.length < 6) {
      setError("A senha precisa ter pelo menos 6 caracteres.");
      return;
    }
    setError("");
    auth.mutate();
  };

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col px-5 pb-10">
      <div className="flex flex-col items-center pt-12 text-center">
        <img src="/icon.svg" alt="Caderneta Digital" className="h-24 w-24 rounded-[26px] shadow-[var(--shadow-pop)]" />
        <h1 className="mt-5 text-3xl font-bold">Caderneta Digital</h1>
        <p className="mt-2 max-w-xs text-[15px] leading-relaxed text-[var(--dim)]">
          O fiado e o caixa da sua loja no celular — sem papel, sem conta errada e com cobrança
          pelo WhatsApp em um toque.
        </p>
      </div>

      <div className="glass mt-8 grid grid-cols-2 gap-1 rounded-full p-1.5" role="tablist" aria-label="Entrar ou criar conta">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "criar"}
          onClick={() => {
            setMode("criar");
            setError("");
          }}
          className={`press min-h-11 rounded-full px-3 font-semibold ${
            mode === "criar" ? "bg-[var(--accent)] text-[var(--on-accent)] shadow-[var(--shadow-card)]" : "text-[var(--dim)]"
          }`}
        >
          Criar conta
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "entrar"}
          onClick={() => {
            setMode("entrar");
            setError("");
          }}
          className={`press min-h-11 rounded-full px-3 font-semibold ${
            mode === "entrar" ? "bg-[var(--accent)] text-[var(--on-accent)] shadow-[var(--shadow-card)]" : "text-[var(--dim)]"
          }`}
        >
          Entrar
        </button>
      </div>

      <form onSubmit={submit} className="card mt-4 rounded-[var(--radius)] p-5">
        {mode === "criar" && (
          <>
            <label className={labelCls} htmlFor="auth-loja">
              Nome da sua loja
            </label>
            <input
              id="auth-loja"
              name="storeName"
              className={inputCls}
              placeholder="Ex.: Mercearia do Seu Zé"
              value={storeName}
              autoComplete="organization"
              onChange={(e) => setStoreName(e.target.value)}
            />
          </>
        )}
        <label className={labelCls} htmlFor="auth-whats">
          Seu WhatsApp (com DDD)
        </label>
        <input
          id="auth-whats"
          name="whatsapp"
          className={inputCls}
          inputMode="tel"
          placeholder="Ex.: 47 99999-1234"
          value={whatsapp}
          autoComplete="tel"
          onChange={(e) => setWhatsapp(e.target.value)}
        />
        <label className={labelCls} htmlFor="auth-senha">
          {mode === "criar" ? "Crie uma senha (mínimo 6 caracteres)" : "Sua senha"}
        </label>
        <input
          id="auth-senha"
          name="password"
          type="password"
          className={inputCls}
          placeholder="••••••"
          value={password}
          autoComplete={mode === "criar" ? "new-password" : "current-password"}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <FieldError>{error}</FieldError>}
        <SubmitButton pending={auth.isPending}>
          {mode === "criar" ? "Criar minha caderneta" : "Entrar na minha caderneta"}
        </SubmitButton>
        <p className="mt-3 text-center text-sm text-[var(--dim)]">
          {mode === "criar"
            ? "Você começa no modo demonstração, sem pagar nada. A caderneta completa é R$ 19,90/mês."
            : "Só você enxerga os dados da sua loja. Cada loja tem a caderneta dela."}
        </p>
      </form>
    </div>
  );
}

/* ================= Aplicativo da loja ================= */

function StoreApp({ store }: { store: StoreInfo }) {
  const queryClient = useQueryClient();
  const today = todayStr();
  const [tab, setTab] = useState<Tab>("fiado");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [notice, setNotice] = useState("");

  const overview = useQuery({
    queryKey: ["overview", today],
    queryFn: () => api.getOverview(today),
  });
  const data = overview.data;

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["overview"] });
  const fail = (message: string) => (error: Error) => {
    setNotice(`${message} ${error.message}`.trim());
  };
  const closeSheet = () => setSheet(null);

  const logout = useMutation({
    mutationFn: () => api.logout(),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ["overview"] });
      queryClient.setQueryData(["me"], { store: null });
    },
  });

  return (
    <div className="min-h-screen text-[var(--text)]">
      <main className="mx-auto w-full max-w-2xl px-4 pb-28">
        {/* ===== Cabeçalho da loja ===== */}
        <header
          className="flex items-center gap-3"
          style={{ paddingTop: "max(1.25rem, env(safe-area-inset-top))" }}
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent)] text-[var(--on-accent)] shadow-[var(--shadow-card)]">
            <Store size={20} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg leading-tight font-bold">{store.storeName}</p>
            <p className="text-sm text-[var(--dim)]">
              {store.planStatus === "active" ? "Assinatura ativa" : "Modo demonstração"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSheet({ type: "assinatura" })}
            aria-label="Ver assinatura"
            className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--accent-deep)] shadow-[var(--shadow-card)] ring-1 ring-[var(--border)]"
          >
            <CreditCard size={19} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => logout.mutate()}
            aria-label="Sair da conta"
            className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--dim)] shadow-[var(--shadow-card)] ring-1 ring-[var(--border)]"
          >
            <LogOut size={19} aria-hidden />
          </button>
        </header>

        {store.planStatus === "demo" && (
          <div
            className="mt-4 rounded-[var(--radius)] p-4 text-white shadow-[var(--shadow-card)]"
            style={{ background: "linear-gradient(120deg, #8a4c0d, #c47c2a)" }}
          >
            <p className="font-bold">Você está no modo demonstração</p>
            <p className="mt-1 text-sm leading-relaxed text-white/85">
              Conheça a caderneta com até 3 clientes, 5 fiados e 10 lançamentos. A caderneta
              completa, sem limite, é <strong>R$ 19,90/mês</strong>.
            </p>
            <button
              type="button"
              onClick={() => setSheet({ type: "assinatura" })}
              className="press mt-3 rounded-full bg-white px-4 py-2 text-sm font-bold text-[#8a4c0d]"
            >
              Ver a assinatura
            </button>
          </div>
        )}

        {/* ===== Caixa de hoje ===== */}
        <section aria-label="Caixa de hoje" className="mt-4">
          <div className="glass rounded-[var(--radius)] p-5">
            <div className="flex items-center gap-2 text-[var(--dim)]">
              <Wallet size={17} aria-hidden />
              <span className="text-sm font-medium">Caixa de hoje · {fmtDate(today)}</span>
            </div>
            {overview.isPending ? (
              <p className="money mt-3 text-4xl font-bold">…</p>
            ) : overview.isError ? (
              <div className="mt-3">
                <p className="text-base">Não consegui carregar o caixa.</p>
                <button
                  type="button"
                  className="press mt-2 rounded-full bg-[var(--accent)] px-4 py-2 font-semibold text-[var(--on-accent)]"
                  onClick={() => overview.refetch()}
                >
                  Tentar de novo
                </button>
              </div>
            ) : (
              <>
                <p
                  className={`money mt-2 text-[44px] leading-none font-bold ${
                    (data?.todayBalanceCents ?? 0) < 0 ? "text-[var(--danger)]" : ""
                  }`}
                >
                  {fmtMoney(data?.todayBalanceCents ?? 0)}
                </p>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-[var(--good-soft)] px-3 py-2">
                    <p className="flex items-center gap-1 text-xs font-medium text-[var(--dim)]">
                      <CircleArrowDown size={14} aria-hidden /> Entrou
                    </p>
                    <p className="money text-lg font-semibold text-[var(--good)]">
                      {fmtMoney(data?.todayInCents ?? 0)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[var(--danger-soft)] px-3 py-2">
                    <p className="flex items-center gap-1 text-xs font-medium text-[var(--dim)]">
                      <CircleArrowUp size={14} aria-hidden /> Saiu
                    </p>
                    <p className="money text-lg font-semibold text-[var(--danger)]">
                      {fmtMoney(data?.todayOutCents ?? 0)}
                    </p>
                  </div>
                </div>
              </>
            )}

            <div className="mt-5 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setSheet({ type: "entrada" })}
                className="press flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl bg-[var(--good)] px-2 py-2 font-semibold text-white"
              >
                <CircleArrowDown size={22} aria-hidden />
                Entrada
              </button>
              <button
                type="button"
                onClick={() => setSheet({ type: "saida" })}
                className="press flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl bg-[var(--surface)] px-2 py-2 font-semibold text-[var(--danger)] shadow-[var(--shadow-card)] ring-1 ring-[var(--border)]"
              >
                <CircleArrowUp size={22} aria-hidden />
                Saída
              </button>
              <button
                type="button"
                onClick={() => setSheet({ type: "fiado" })}
                className="press flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl bg-[var(--accent)] px-2 py-2 font-semibold text-[var(--on-accent)]"
              >
                <NotebookPen size={22} aria-hidden />
                Novo fiado
              </button>
            </div>
          </div>

          {data && data.totalReceivableCents > 0 && (
            <button
              type="button"
              onClick={() => setTab("fiado")}
              className="press card mt-3 flex w-full items-center justify-between rounded-[var(--radius)] px-5 py-4 text-left"
            >
              <span>
                <span className="block text-sm text-[var(--dim)]">Fiado a receber</span>
                <span className="money text-2xl font-bold">{fmtMoney(data.totalReceivableCents)}</span>
              </span>
              {data.overdueCount > 0 ? (
                <span className="flex items-center gap-1.5 rounded-full bg-[var(--danger-soft)] px-3 py-1.5 text-sm font-semibold text-[var(--danger)]">
                  <CircleAlert size={16} aria-hidden />
                  {data.overdueCount} vencido{data.overdueCount > 1 ? "s" : ""} ·{" "}
                  {fmtMoney(data.overdueCents)}
                </span>
              ) : (
                <span className="rounded-full bg-[var(--good-soft)] px-3 py-1.5 text-sm font-semibold text-[var(--good)]">
                  Nada vencido
                </span>
              )}
            </button>
          )}
        </section>

        {notice && (
          <p role="status" className="fade-in mt-3 rounded-xl bg-[var(--danger-soft)] px-4 py-3 text-sm font-medium text-[var(--danger)]">
            {notice}
            <button
              type="button"
              aria-label="Fechar aviso"
              className="float-right"
              onClick={() => setNotice("")}
            >
              <X size={16} aria-hidden />
            </button>
          </p>
        )}

        {/* ===== Abas ===== */}
        <nav aria-label="Seções" className="glass sticky top-3 z-20 mt-5 grid grid-cols-3 gap-1 rounded-full p-1.5">
          <TabButton active={tab === "fiado"} onClick={() => setTab("fiado")} icon={<Users size={17} aria-hidden />}>
            Fiado
          </TabButton>
          <TabButton active={tab === "caixa"} onClick={() => setTab("caixa")} icon={<Wallet size={17} aria-hidden />}>
            Caixa
          </TabButton>
          <TabButton
            active={tab === "como-funciona"}
            onClick={() => setTab("como-funciona")}
            icon={<BookOpenText size={17} aria-hidden />}
          >
            Como é
          </TabButton>
        </nav>

        {data && tab === "fiado" && (
          <FiadoSection
            data={data}
            onNewCustomer={() => setSheet({ type: "cliente-novo" })}
            onEditCustomer={(customer) => setSheet({ type: "cliente-editar", customer })}
            onNewDebt={(customerId) => setSheet({ type: "fiado", customerId })}
            onPay={(debt) => setSheet({ type: "pagamento", debt })}
            onFail={fail}
            invalidate={invalidate}
          />
        )}

        {data && tab === "caixa" && (
          <CaixaSection data={data} today={today} onFail={fail} invalidate={invalidate} />
        )}

        {tab === "como-funciona" && <ComoFunciona />}

        {overview.isPending && tab !== "como-funciona" && (
          <p className="mt-8 text-center text-[var(--dim)]">Carregando sua caderneta…</p>
        )}
      </main>

      {sheet && (
        <SheetShell title={sheetTitle(sheet)} onClose={closeSheet}>
          {(sheet.type === "entrada" || sheet.type === "saida") && (
            <MovementForm
              kind={sheet.type}
              today={today}
              onDone={() => {
                closeSheet();
                invalidate();
              }}
              onFail={fail("Não consegui salvar o lançamento.")}
            />
          )}
          {(sheet.type === "cliente-novo" || sheet.type === "cliente-editar") && (
            <CustomerForm
              customer={sheet.type === "cliente-editar" ? sheet.customer : undefined}
              onDone={() => {
                closeSheet();
                invalidate();
              }}
              onFail={fail("Não consegui salvar o cliente.")}
            />
          )}
          {sheet.type === "fiado" && (
            <DebtForm
              customers={data?.customers ?? []}
              initialCustomerId={sheet.customerId}
              onNewCustomer={() => setSheet({ type: "cliente-novo" })}
              onDone={() => {
                closeSheet();
                invalidate();
              }}
              onFail={fail("Não consegui anotar o fiado.")}
            />
          )}
          {sheet.type === "pagamento" && (
            <PaymentForm
              debt={sheet.debt}
              today={today}
              onDone={() => {
                closeSheet();
                invalidate();
              }}
              onFail={fail("Não consegui registrar o pagamento.")}
            />
          )}
          {sheet.type === "assinatura" && (
            <SubscriptionSheet store={store} onClose={closeSheet} />
          )}
        </SheetShell>
      )}
    </div>
  );
}

function sheetTitle(sheet: NonNullable<Sheet>): string {
  switch (sheet.type) {
    case "entrada":
      return "Nova entrada no caixa";
    case "saida":
      return "Nova saída do caixa";
    case "cliente-novo":
      return "Novo cliente";
    case "cliente-editar":
      return "Editar cliente";
    case "fiado":
      return "Anotar fiado";
    case "pagamento":
      return "Receber pagamento";
    case "assinatura":
      return "Assinatura";
  }
}

function TabButton({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`press flex min-h-11 items-center justify-center gap-1.5 rounded-full px-2 text-[15px] font-semibold ${
        active
          ? "bg-[var(--accent)] text-[var(--on-accent)] shadow-[var(--shadow-card)]"
          : "text-[var(--dim)]"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

function SheetShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button
        type="button"
        aria-label="Fechar"
        className="absolute inset-0 bg-black/45"
        onClick={onClose}
      />
      <div className="sheet-in glass-strong relative max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-[26px] p-5 pb-safe sm:rounded-[26px]"
        style={{ background: "var(--glass-strong)", boxShadow: "var(--shadow-pop)", border: "1px solid var(--border)" }}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold">{title}</h2>
          <button
            type="button"
            aria-label="Fechar formulário"
            onClick={onClose}
            className="press flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-alt)]"
          >
            <X size={19} aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const inputCls =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-base text-[var(--text)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]";
const labelCls = "mb-1.5 block text-sm font-semibold text-[var(--dim)]";

function FieldError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="mt-2 rounded-lg bg-[var(--danger-soft)] px-3 py-2 text-sm font-medium text-[var(--danger)]">
      {children}
    </p>
  );
}

function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="press mt-5 flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-4 py-3 text-lg font-bold text-[var(--on-accent)] disabled:opacity-60"
    >
      <Check size={20} aria-hidden />
      {pending ? "Salvando…" : children}
    </button>
  );
}

function MoneyInput({
  id,
  value,
  onChange,
  autoFocus,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <div className="relative">
      <span className="money pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-lg font-semibold text-[var(--dim)]">
        R$
      </span>
      <input
        id={id}
        aria-label="Valor em reais"
        className={`${inputCls} money pl-12 text-xl font-bold`}
        inputMode="decimal"
        placeholder="0,00"
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

/* ================= Assinatura ================= */

function SubscriptionSheet({ store, onClose }: { store: StoreInfo; onClose: () => void }) {
  if (store.planStatus === "active") {
    return (
      <div>
        <div className="rounded-2xl bg-[var(--good-soft)] px-4 py-4 text-center">
          <Check size={30} aria-hidden className="mx-auto text-[var(--good)]" />
          <p className="mt-2 text-lg font-bold text-[var(--good)]">Assinatura ativa</p>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Sua caderneta está completa e sem limites. Bom trabalho!
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="press mt-5 flex min-h-13 w-full items-center justify-center rounded-2xl bg-[var(--accent)] px-4 py-3 text-lg font-bold text-[var(--on-accent)]"
        >
          Voltar pra caderneta
        </button>
      </div>
    );
  }
  const includes = [
    "Clientes e fiados sem limite",
    "Caixa do dia completo, com entradas e saídas",
    "Fiado vencido avisado em vermelho",
    "Cobrança pelo WhatsApp com um toque",
    "Pagamento parcial que acerta o saldo sozinho",
  ];
  return (
    <div>
      <p className="text-[var(--dim)]">Caderneta Digital completa, sem limite:</p>
      <p className="money mt-2 text-4xl font-bold">
        R$ 19,90<span className="text-lg font-semibold text-[var(--dim)]">/mês</span>
      </p>
      <ul className="mt-4 space-y-2">
        {includes.map((item) => (
          <li key={item} className="flex items-start gap-2 text-[15px]">
            <Check size={17} aria-hidden className="mt-0.5 shrink-0 text-[var(--good)]" />
            {item}
          </li>
        ))}
      </ul>
      <div className="mt-4 rounded-xl bg-[var(--warn-soft)] px-3.5 py-3 text-sm leading-relaxed font-medium text-[var(--warn)]">
        O pagamento é mensal, por Pix. A cobrança entra no ar em breve — por enquanto, sua conta
        fica no modo demonstração, pra você conhecer a ferramenta sem pagar nada.
      </div>
      <button
        type="button"
        onClick={onClose}
        className="press mt-5 flex min-h-13 w-full items-center justify-center rounded-2xl bg-[var(--accent)] px-4 py-3 text-lg font-bold text-[var(--on-accent)]"
      >
        Entendi
      </button>
    </div>
  );
}

/* ================= Formulários ================= */

function MovementForm({
  kind,
  today,
  onDone,
  onFail,
}: {
  kind: "entrada" | "saida";
  today: string;
  onDone: () => void;
  onFail: (e: Error) => void;
}) {
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(today);
  const [error, setError] = useState("");

  const add = useMutation({
    mutationFn: async () =>
      await api.addMovement({
        kind,
        amountCents: parseMoney(amount) ?? 0,
        description: description.trim(),
        entryDate: date,
      }),
    onSuccess: onDone,
    onError: onFail,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const cents = parseMoney(amount);
    if (cents == null) {
      setError("Escreva o valor, por exemplo 48,50.");
      return;
    }
    if (!date) {
      setError("Escolha a data do lançamento.");
      return;
    }
    setError("");
    add.mutate();
  };

  return (
    <form onSubmit={submit}>
      <label className={labelCls} htmlFor="mov-valor">
        Quanto {kind === "entrada" ? "entrou" : "saiu"}?
      </label>
      <MoneyInput id="mov-valor" value={amount} onChange={setAmount} autoFocus />
      <label className={labelCls} htmlFor="mov-desc">
        O que foi? (pode deixar em branco)
      </label>
      <input
        name="description"
        id="mov-desc"
        className={inputCls}
        placeholder={kind === "entrada" ? "Ex.: venda no balcão" : "Ex.: compra de mercadoria"}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <label className={labelCls} htmlFor="mov-data">
        Dia
      </label>
      <input
        id="mov-data"
        type="date"
        className={inputCls}
        value={date}
        onChange={(e) => setDate(e.target.value)}
      />
      {error && <FieldError>{error}</FieldError>}
      <SubmitButton pending={add.isPending}>Salvar {kind === "entrada" ? "entrada" : "saída"}</SubmitButton>
    </form>
  );
}

function CustomerForm({
  customer,
  onDone,
  onFail,
}: {
  customer?: Customer;
  onDone: () => void;
  onFail: (e: Error) => void;
}) {
  const [name, setName] = useState(customer?.name ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [note, setNote] = useState(customer?.note ?? "");
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: async () =>
      customer
        ? await api.updateCustomer({ id: customer.id, name: name.trim(), phone: phone.trim(), note: note.trim() })
        : await api.addCustomer({ name: name.trim(), phone: phone.trim(), note: note.trim() }),
    onSuccess: onDone,
    onError: onFail,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Escreva o nome do cliente.");
      return;
    }
    setError("");
    save.mutate();
  };

  return (
    <form onSubmit={submit}>
      <label className={labelCls} htmlFor="cli-nome">
        Nome do cliente
      </label>
      <input
        name="name"
        id="cli-nome"
        className={inputCls}
        placeholder="Ex.: Seu Zé da esquina"
        value={name}
        autoFocus={!customer}
        onChange={(e) => setName(e.target.value)}
      />
      <label className={labelCls} htmlFor="cli-fone">
        WhatsApp (com DDD) — pra cobrar com um toque
      </label>
      <input
        name="phone"
        id="cli-fone"
        className={inputCls}
        inputMode="tel"
        placeholder="Ex.: 47 99999-1234"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
      />
      <label className={labelCls} htmlFor="cli-obs">
        Observação (pode deixar em branco)
      </label>
      <input
        name="note"
        id="cli-obs"
        className={inputCls}
        placeholder="Ex.: paga toda sexta"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {error && <FieldError>{error}</FieldError>}
      <SubmitButton pending={save.isPending}>{customer ? "Salvar alterações" : "Cadastrar cliente"}</SubmitButton>
    </form>
  );
}

function DebtForm({
  customers,
  initialCustomerId,
  onNewCustomer,
  onDone,
  onFail,
}: {
  customers: Customer[];
  initialCustomerId?: number;
  onNewCustomer: () => void;
  onDone: () => void;
  onFail: (e: Error) => void;
}) {
  const [customerId, setCustomerId] = useState<number | "">(initialCustomerId ?? "");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState(plusDays(7));
  const [error, setError] = useState("");

  const add = useMutation({
    mutationFn: async () =>
      await api.addDebt({
        customerId: typeof customerId === "number" ? customerId : 0,
        description: description.trim(),
        amountCents: parseMoney(amount) ?? 0,
        dueDate,
      }),
    onSuccess: onDone,
    onError: onFail,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (typeof customerId !== "number") {
      setError("Escolha o cliente. Se ele ainda não está cadastrado, toque em “Cadastrar cliente novo”.");
      return;
    }
    const cents = parseMoney(amount);
    if (cents == null) {
      setError("Escreva o valor do fiado, por exemplo 48,50.");
      return;
    }
    if (!dueDate) {
      setError("Escolha o dia do vencimento.");
      return;
    }
    setError("");
    add.mutate();
  };

  return (
    <form onSubmit={submit}>
      <label className={labelCls} htmlFor="fia-cliente">
        Quem pegou fiado?
      </label>
      {customers.length === 0 ? (
        <p className="rounded-xl bg-[var(--warn-soft)] px-3.5 py-3 text-sm font-medium text-[var(--warn)]">
          Nenhum cliente cadastrado ainda. Cadastre o primeiro aqui embaixo — leva 20 segundos.
        </p>
      ) : (
        <select
          id="fia-cliente"
          aria-label="Cliente do fiado"
          className={inputCls}
          value={customerId === "" ? "" : String(customerId)}
          onChange={(e) => setCustomerId(e.target.value ? Number(e.target.value) : "")}
        >
          <option value="">Escolher cliente…</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        onClick={onNewCustomer}
        className="press mt-2 flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3.5 py-2 text-sm font-semibold text-[var(--accent-deep)]"
      >
        <UserPlus size={16} aria-hidden /> Cadastrar cliente novo
      </button>

      <label className={labelCls} htmlFor="fia-desc">
        O que ele pegou? (pode deixar em branco)
      </label>
      <input
        name="description"
        id="fia-desc"
        className={inputCls}
        placeholder="Ex.: arroz, feijão e carne"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <label className={labelCls} htmlFor="fia-valor">
        Valor do fiado
      </label>
      <MoneyInput id="fia-valor" value={amount} onChange={setAmount} />
      <label className={labelCls} htmlFor="fia-vence">
        Paga até que dia?
      </label>
      <input
        id="fia-vence"
        type="date"
        className={inputCls}
        value={dueDate}
        onChange={(e) => setDueDate(e.target.value)}
      />
      {error && <FieldError>{error}</FieldError>}
      <SubmitButton pending={add.isPending}>Anotar fiado</SubmitButton>
    </form>
  );
}

function PaymentForm({
  debt,
  today,
  onDone,
  onFail,
}: {
  debt: Debt;
  today: string;
  onDone: () => void;
  onFail: (e: Error) => void;
}) {
  const [amount, setAmount] = useState((debt.remainingCents / 100).toFixed(2).replace(".", ","));
  const [error, setError] = useState("");

  const pay = useMutation({
    mutationFn: async () =>
      await api.registerPayment({ debtId: debt.id, amountCents: parseMoney(amount) ?? 0, today }),
    onSuccess: onDone,
    onError: onFail,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const cents = parseMoney(amount);
    if (cents == null) {
      setError("Escreva quanto a pessoa pagou.");
      return;
    }
    if (cents > debt.remainingCents) {
      setError(`Ela só deve ${fmtMoney(debt.remainingCents)} nesse fiado.`);
      return;
    }
    setError("");
    pay.mutate();
  };

  return (
    <form onSubmit={submit}>
      <p className="rounded-xl bg-[var(--surface-alt)] px-3.5 py-3 text-sm">
        <strong>{debt.customerName}</strong>
        {debt.description.trim() ? ` — ${debt.description}` : " — fiado"}
        <br />
        Deve <strong className="money">{fmtMoney(debt.remainingCents)}</strong> de{" "}
        <span className="money">{fmtMoney(debt.totalCents)}</span> · vence {fmtDate(debt.dueDate)}
      </p>
      <label className={labelCls} htmlFor="pag-valor">
        Quanto ela pagou agora?
      </label>
      <MoneyInput id="pag-valor" value={amount} onChange={setAmount} autoFocus />
      <p className="mt-2 text-sm text-[var(--dim)]">
        Pode ser só uma parte. O valor entra no caixa de hoje automaticamente.
      </p>
      {error && <FieldError>{error}</FieldError>}
      <SubmitButton pending={pay.isPending}>Registrar pagamento</SubmitButton>
    </form>
  );
}

/* ================= Seção Fiado ================= */

function FiadoSection({
  data,
  onNewCustomer,
  onEditCustomer,
  onNewDebt,
  onPay,
  onFail,
  invalidate,
}: {
  data: Overview;
  onNewCustomer: () => void;
  onEditCustomer: (c: Customer) => void;
  onNewDebt: (customerId: number) => void;
  onPay: (d: Debt) => void;
  onFail: (message: string) => (e: Error) => void;
  invalidate: () => void;
}) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);

  const delCustomer = useMutation({
    mutationFn: async (id: number) => await api.deleteCustomer({ id }),
    onSuccess: () => {
      setConfirmDelete(null);
      invalidate();
    },
    onError: onFail("Não consegui remover o cliente."),
  });
  const delDebt = useMutation({
    mutationFn: async (id: number) => await api.deleteDebt({ id }),
    onSuccess: invalidate,
    onError: onFail("Não consegui apagar o fiado."),
  });

  const sorted = useMemo(
    () => [...data.customers].sort((a, b) => b.openCents - a.openCents || a.name.localeCompare(b.name)),
    [data.customers],
  );
  const openDebtsByCustomer = useMemo(() => {
    const map = new Map<number, Debt[]>();
    for (const d of data.debts) {
      if (d.paid) continue;
      const list = map.get(d.customerId) ?? [];
      list.push(d);
      map.set(d.customerId, list);
    }
    return map;
  }, [data.debts]);

  return (
    <section aria-label="Clientes e fiado" className="fade-in mt-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Quem está devendo</h2>
        <button
          type="button"
          onClick={onNewCustomer}
          className="press flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 font-semibold text-[var(--on-accent)]"
        >
          <Plus size={17} aria-hidden /> Cliente
        </button>
      </div>

      {sorted.length === 0 ? (
        <div className="card mt-4 rounded-[var(--radius)] p-5 text-center">
          <Users size={34} aria-hidden className="mx-auto text-[var(--accent)]" />
          <p className="mt-2 font-semibold">Nenhum cliente cadastrado ainda</p>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Cadastre o primeiro cliente e anote o fiado dele. Depois é só acompanhar quem deve e
            cobrar pelo WhatsApp com um toque.
          </p>
          <button
            type="button"
            onClick={onNewCustomer}
            className="press mt-4 rounded-full bg-[var(--accent)] px-5 py-2.5 font-semibold text-[var(--on-accent)]"
          >
            Cadastrar primeiro cliente
          </button>
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {sorted.map((customer) => {
            const debts = openDebtsByCustomer.get(customer.id) ?? [];
            const hasOverdue = debts.some((d) => d.overdue);
            const isOpen = expanded === customer.id;
            const wa = whatsappUrl(customer.phone, chargeMessage(customer.name, debts));
            return (
              <li key={customer.id} className="card overflow-hidden rounded-[var(--radius)]">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setExpanded(isOpen ? null : customer.id)}
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
                >
                  <span
                    aria-hidden
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-base font-bold text-[var(--accent-deep)]"
                  >
                    {customer.name.trim().charAt(0).toUpperCase() || "?"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{customer.name}</span>
                    <span className="block text-sm text-[var(--dim)]">
                      {customer.debtCount === 0
                        ? "Nada devendo"
                        : `${customer.debtCount} fiado${customer.debtCount > 1 ? "s" : ""} em aberto`}
                      {customer.note ? ` · ${customer.note}` : ""}
                    </span>
                  </span>
                  <span
                    className={`money shrink-0 text-lg font-bold ${
                      customer.openCents === 0
                        ? "text-[var(--good)]"
                        : hasOverdue
                          ? "text-[var(--danger)]"
                          : ""
                    }`}
                  >
                    {customer.openCents === 0 ? "Em dia" : fmtMoney(customer.openCents)}
                  </span>
                  <ChevronDown
                    size={18}
                    aria-hidden
                    className={`shrink-0 text-[var(--dim)] transition-transform ${isOpen ? "rotate-180" : ""}`}
                  />
                </button>

                {isOpen && (
                  <div className="border-t border-[var(--border)] px-4 py-3">
                    {debts.length === 0 ? (
                      <p className="text-sm text-[var(--dim)]">Esse cliente não deve nada no momento.</p>
                    ) : (
                      <ul className="space-y-2.5">
                        {debts.map((debt) => (
                          <li
                            key={debt.id}
                            className={`rounded-xl px-3.5 py-3 ${
                              debt.overdue ? "bg-[var(--danger-soft)]" : "bg-[var(--surface-alt)]"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-medium">
                                  {debt.description.trim() || "Fiado"}
                                </p>
                                <p
                                  className={`flex items-center gap-1 text-sm ${
                                    debt.overdue ? "font-semibold text-[var(--danger)]" : "text-[var(--dim)]"
                                  }`}
                                >
                                  <CalendarClock size={14} aria-hidden />
                                  {debt.overdue ? "Venceu" : "Vence"} {fmtDate(debt.dueDate)}
                                  {debt.paidCents > 0 &&
                                    ` · já pagou ${fmtMoney(debt.paidCents)}`}
                                </p>
                              </div>
                              <p className="money shrink-0 text-lg font-bold">
                                {fmtMoney(debt.remainingCents)}
                              </p>
                            </div>
                            <div className="mt-2.5 flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => onPay(debt)}
                                className="press flex items-center gap-1.5 rounded-full bg-[var(--good)] px-3.5 py-2 text-sm font-semibold text-white"
                              >
                                <Check size={15} aria-hidden /> Recebeu
                              </button>
                              <button
                                type="button"
                                aria-label={`Apagar fiado de ${fmtMoney(debt.remainingCents)} de ${customer.name}`}
                                onClick={() => delDebt.mutate(debt.id)}
                                className="press flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3.5 py-2 text-sm font-medium text-[var(--dim)] ring-1 ring-[var(--border)]"
                              >
                                <Trash2 size={15} aria-hidden /> Apagar
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onNewDebt(customer.id)}
                        className="press flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)]"
                      >
                        <NotebookPen size={15} aria-hidden /> Novo fiado
                      </button>
                      {debts.length > 0 &&
                        (wa ? (
                          <a
                            href={wa}
                            target="_blank"
                            rel="noreferrer"
                            className="press flex min-h-11 items-center gap-1.5 rounded-full bg-[#1faa55] px-4 py-2 text-sm font-semibold text-white"
                          >
                            <MessageCircle size={15} aria-hidden /> Cobrar no WhatsApp
                          </a>
                        ) : (
                          <span className="flex items-center rounded-full bg-[var(--warn-soft)] px-3.5 py-2 text-sm font-medium text-[var(--warn)]">
                            Cadastre o WhatsApp dele pra cobrar com um toque
                          </span>
                        ))}
                      <button
                        type="button"
                        onClick={() => onEditCustomer(customer)}
                        className="press flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-3.5 py-2 text-sm font-medium"
                      >
                        <Pencil size={15} aria-hidden /> Editar
                      </button>
                      {confirmDelete === customer.id ? (
                        <button
                          type="button"
                          onClick={() => delCustomer.mutate(customer.id)}
                          className="press flex items-center gap-1.5 rounded-full bg-[var(--danger)] px-3.5 py-2 text-sm font-semibold text-white"
                        >
                          <Trash2 size={15} aria-hidden /> Confirmar remoção
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(customer.id)}
                          className="press flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3.5 py-2 text-sm font-medium text-[var(--danger)] ring-1 ring-[var(--border)]"
                        >
                          <Trash2 size={15} aria-hidden /> Remover
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ================= Seção Caixa ================= */

function CaixaSection({
  data,
  today,
  onFail,
  invalidate,
}: {
  data: Overview;
  today: string;
  onFail: (message: string) => (e: Error) => void;
  invalidate: () => void;
}) {
  const del = useMutation({
    mutationFn: async (id: number) => await api.deleteMovement({ id }),
    onSuccess: invalidate,
    onError: onFail("Não consegui apagar o lançamento."),
  });

  const groups = useMemo(() => {
    const map = new Map<string, Movement[]>();
    for (const m of data.movements) {
      const list = map.get(m.entryDate) ?? [];
      list.push(m);
      map.set(m.entryDate, list);
    }
    return [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [data.movements]);

  return (
    <section aria-label="Lançamentos do caixa" className="fade-in mt-5">
      <h2 className="text-xl font-bold">Lançamentos</h2>
      {data.movements.length === 0 ? (
        <div className="card mt-4 rounded-[var(--radius)] p-5 text-center">
          <Wallet size={34} aria-hidden className="mx-auto text-[var(--accent)]" />
          <p className="mt-2 font-semibold">Nenhum lançamento ainda</p>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Use os botões Entrada e Saída lá em cima pra anotar o que entra e sai do caixa. Em
            segundos, sem papel.
          </p>
        </div>
      ) : (
        groups.map(([date, items]) => (
          <div key={date} className="mt-5">
            <h3 className="text-sm font-bold tracking-wide text-[var(--dim)] uppercase">
              {date === today ? `Hoje · ${fmtDate(date)}` : fmtDate(date)}
            </h3>
            <ul className="card mt-2 divide-y divide-[var(--border)] rounded-[var(--radius)]">
              {items.map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                  {m.kind === "entrada" ? (
                    <CircleArrowDown size={22} aria-hidden className="shrink-0 text-[var(--good)]" />
                  ) : (
                    <CircleArrowUp size={22} aria-hidden className="shrink-0 text-[var(--danger)]" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {m.description.trim() || (m.kind === "entrada" ? "Entrada" : "Saída")}
                    </span>
                    {m.customerName && (
                      <span className="block text-sm text-[var(--dim)]">{m.customerName}</span>
                    )}
                  </span>
                  <span
                    className={`money shrink-0 font-bold ${
                      m.kind === "entrada" ? "text-[var(--good)]" : "text-[var(--danger)]"
                    }`}
                  >
                    {m.kind === "entrada" ? "+" : "−"} {fmtMoney(m.amountCents)}
                  </span>
                  <button
                    type="button"
                    aria-label={`Apagar lançamento ${m.description || m.kind} de ${fmtMoney(m.amountCents)}`}
                    onClick={() => del.mutate(m.id)}
                    className="press flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)]"
                  >
                    <Trash2 size={16} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}

/* ================= Como funciona ================= */

function ComoFunciona() {
  const steps: { title: string; text: string }[] = [
    {
      title: "1. Anota na hora",
      text: "Vendeu no dinheiro, no Pix ou no fiado? Toca em Entrada, Saída ou Novo fiado e escreve o valor. Leva menos de 10 segundos — igual rabiscar na caderneta de papel, só que sem perder a folha.",
    },
    {
      title: "2. O fiado fica na ficha do cliente",
      text: "Cada cliente tem a ficha dele: o que pegou, quanto deve e até que dia prometeu pagar. Pagou só uma parte? Registra a parte — o saldo se acerta sozinho.",
    },
    {
      title: "3. Venceu, aparece em vermelho",
      text: "Passou do dia e não pagou, a caderneta avisa: o nome sobe na lista com o valor em vermelho. Nada de fiado esquecido no fundo da gaveta.",
    },
    {
      title: "4. Cobra pelo WhatsApp com um toque",
      text: "Um toque e abre o WhatsApp do cliente já com a mensagem pronta, com os itens e o total. Sem digitar nada, sem constrangimento de cobrar de cabeça.",
    },
    {
      title: "5. No fim do dia, o caixa fecha certo",
      text: "Entrou, saiu, saldo do dia — tudo somado na hora, no topo da tela. O lojista sabe quanto fez hoje sem contar nota por nota.",
    },
  ];
  return (
    <section aria-label="Como funciona a caderneta" className="fade-in mt-5">
      <h2 className="text-xl font-bold">Como funciona na prática</h2>
      <p className="mt-1 text-[var(--dim)]">
        É o mesmo jeito da caderneta de papel que todo lojista já conhece — só que no celular, com
        a conta feita e a cobrança pronta.
      </p>
      <ol className="mt-4 space-y-3">
        {steps.map((s) => (
          <li key={s.title} className="card rounded-[var(--radius)] p-4">
            <h3 className="font-bold text-[var(--accent-deep)]">{s.title}</h3>
            <p className="mt-1 text-[15px] leading-relaxed">{s.text}</p>
          </li>
        ))}
      </ol>
      <div className="glass mt-4 rounded-[var(--radius)] p-4">
        <h3 className="font-bold">De onde veio a ideia</h3>
        <p className="mt-1 text-[15px] leading-relaxed">
          Na Índia, um aplicativo chamado Khatabook fez exatamente isso — trocou a caderneta de
          papel dos lojistas por uma digital simples — e passou de 10 milhões de lojistas usando
          todo mês. Esta Caderneta Digital segue o mesmo modelo, em português e do jeito do
          comércio brasileiro: Pix, fiado e WhatsApp.
        </p>
      </div>
    </section>
  );
}
