# Caderneta Digital

Versão real (produto) da Caderneta Digital do Senhor Amorim — caderneta de fiado e caixa para pequenos lojistas, no modelo do Khatabook, em português e do jeito do comércio brasileiro (Pix, fiado e WhatsApp).

**No ar em:** https://caderneta.senhoramorim.com.br

## O que é

- Cada lojista cria a própria conta (nome da loja + WhatsApp + senha) e só enxerga os dados da própria loja.
- Caixa do dia (entrou / saiu / saldo), ficha de cliente, fiado com vencimento (vencido em vermelho), pagamento parcial que acerta o saldo e entra no caixa, cobrança pelo WhatsApp com um toque.
- PWA instalável: o lojista adiciona o ícone à tela inicial e usa como aplicativo, sem baixar nada de loja.
- **Assinatura: R$ 19,90/mês** (plano único, ferramenta completa). Conta nova entra em **modo demonstração** limitado (até 3 clientes, 5 fiados e 10 lançamentos). A cobrança por Pix **ainda não está ativada** — as telas mostram o preço e a ativação é manual por enquanto (ver abaixo).

## Como roda

- **Frontend:** React + Vite + Tailwind, hospedado na **Vercel** (projeto ligado a este repositório).
- **API:** 6 funções serverless em `api/` (Vercel Functions, Node — limite do plano Hobby): `auth` (entrar/criar conta/sair/sessão), `overview`, `customers`, `movements` e `debts` (ações via `?action=`), e `admin-activate` (ativação manual interna).
- **Banco de dados:** Cloudflare **D1** (SQLite) chamado `caderneta-digital`, acessado pela API HTTP da Cloudflare com um token de conta restrito a D1 (somente leitura/escrita de D1). Nenhum dado passa pelo Render.
- **Sessão:** cookie assinado (HMAC) com validade de 30 dias; senhas com hash scrypt (nativo do Node).

## Variáveis de ambiente (Vercel)

| Nome | O que é |
| --- | --- |
| `CF_ACCOUNT_ID` | ID da conta Cloudflare dona do D1 |
| `CF_D1_DATABASE_ID` | UUID do banco `caderneta-digital` |
| `CF_API_TOKEN` | Token Cloudflare restrito a D1 (sensível) |
| `SESSION_SECRET` | Segredo de assinatura da sessão (sensível) |
| `ADMIN_KEY` | Chave da ativação manual de assinatura (sensível) |

Valores nunca ficam no repositório — só no painel da Vercel.

## Ativação manual de uma assinatura

Enquanto a cobrança por Pix não é ligada, a liberação de uma loja é feita com uma chamada protegida:

```
POST /api/admin-activate
{ "whatsapp": "47999991234", "key": "<ADMIN_KEY>" }
```

Isso muda a loja para `plan_status = 'active'` (sem limites). Não existe tela pública para isso.

## Desenvolvimento

```
npm install
npm run build      # gera os ícones do PWA (prebuild) e o site em dist/
npm run typecheck  # confere os tipos do cliente e da API
```

Os PNGs do PWA são gerados de `public/icon.svg` por `scripts/make-icons.mjs` a cada build (não são versionados).
