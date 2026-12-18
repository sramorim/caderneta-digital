import {
  ApiError,
  clearSessionCookie,
  d1,
  getStore,
  handleError,
  hashPassword,
  makeSessionCookie,
  normalizeWhatsapp,
  publicStore,
  readBody,
  requirePost,
  sendJson,
  verifyPassword,
  type StoreRow,
} from "./_lib.js";

// Uma única função para entrar, criar conta, sair e consultar a sessão:
// GET  /api/auth              -> { store | null }
// POST /api/auth?action=register | login | logout
export default async function handler(req: any, res: any) {
  try {
    const url = new URL(req.url ?? "", "https://local");
    const action = url.searchParams.get("action") ?? "";

    if (req.method === "GET" && action === "") {
      const store = await getStore(req);
      sendJson(res, 200, { store: store ? publicStore(store) : null });
      return;
    }

    requirePost(req);

    if (action === "logout") {
      res.setHeader("Set-Cookie", clearSessionCookie());
      sendJson(res, 200, { ok: true });
      return;
    }

    const body = await readBody(req);

    if (action === "register") {
      const storeName = typeof body.storeName === "string" ? body.storeName.trim() : "";
      if (storeName.length < 2 || storeName.length > 80) {
        throw new ApiError(400, "Escreva o nome da sua loja (de 2 a 80 letras).");
      }
      const whatsapp = normalizeWhatsapp(String(body.whatsapp ?? ""));
      if (!whatsapp) {
        throw new ApiError(400, "Escreva seu WhatsApp com DDD, por exemplo 47 99999-1234.");
      }
      const password = typeof body.password === "string" ? body.password : "";
      if (password.length < 6 || password.length > 100) {
        throw new ApiError(400, "A senha precisa ter pelo menos 6 caracteres.");
      }
      const existing = await d1("SELECT id FROM stores WHERE whatsapp = ?", [whatsapp]);
      if (existing.length > 0) {
        throw new ApiError(409, "Esse WhatsApp já tem conta. Toque em “Entrar” para acessar.");
      }
      const passwordHash = await hashPassword(password);
      const rows = await d1<StoreRow>(
        "INSERT INTO stores (store_name, whatsapp, password_hash, plan_status, created_at) VALUES (?, ?, ?, 'demo', ?) RETURNING id, store_name, whatsapp, password_hash, plan_status, created_at",
        [storeName, whatsapp, passwordHash, Date.now()],
      );
      const store = rows[0];
      if (!store) throw new Error("Falha ao criar a conta.");
      res.setHeader("Set-Cookie", makeSessionCookie(store.id));
      sendJson(res, 201, { store: publicStore(store) });
      return;
    }

    if (action === "login") {
      const whatsapp = normalizeWhatsapp(String(body.whatsapp ?? ""));
      const password = typeof body.password === "string" ? body.password : "";
      if (!whatsapp || !password) {
        throw new ApiError(400, "Escreva seu WhatsApp e sua senha.");
      }
      const rows = await d1<StoreRow>(
        "SELECT id, store_name, whatsapp, password_hash, plan_status, created_at FROM stores WHERE whatsapp = ?",
        [whatsapp],
      );
      const store = rows[0];
      if (!store || !(await verifyPassword(password, store.password_hash))) {
        throw new ApiError(401, "WhatsApp ou senha não conferem. Confira e tente de novo.");
      }
      res.setHeader("Set-Cookie", makeSessionCookie(store.id));
      sendJson(res, 200, { store: publicStore(store) });
      return;
    }

    throw new ApiError(404, "Ação não encontrada.");
  } catch (err) {
    handleError(res, err);
  }
}
