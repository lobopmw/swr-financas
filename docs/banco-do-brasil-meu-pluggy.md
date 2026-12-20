# Banco do Brasil via Meu Pluggy (Open Finance)

O Importador Inteligente pode puxar lançamentos da conta corrente e do cartão do
Banco do Brasil direto do Open Finance, pelo **Meu Pluggy** (Pluggy Passport), que
libera acesso à API para ler as **suas próprias** contas.

As chaves da Pluggy ficam só no Supabase, na Edge Function `pluggy-proxy`. O
navegador manda apenas o token de login do usuário.

## 1. Conectar o banco e gerar as chaves (Meu Pluggy)

1. Entre em <https://meu.pluggy.ai> e conecte o Banco do Brasil (autorização do
   Open Finance pelo app do BB).
2. Abra **Acesso à API**, ative o acesso e marque a conexão do Banco do Brasil.
3. Copie o **Client ID** e o **Client Secret** (o secret aparece uma vez só).
4. Copie o **itemId** da conexão do Banco do Brasil.

A autorização do Open Finance vale 1 ano. Quando vencer, o app mostra o aviso e é
só renovar no Meu Pluggy.

## 2. Publicar a Edge Function (painel do Supabase)

1. Edge Functions → **Deploy a new function** → nome `pluggy-proxy`.
2. Cole o conteúdo de `supabase/functions/pluggy-proxy/index.ts`.
3. Deixe **Verify JWT** ligado (a função também confere o login).

## 3. Secrets (Edge Functions → Secrets)

| Nome | Valor |
|---|---|
| `PLUGGY_CLIENT_ID` | Client ID do Meu Pluggy |
| `PLUGGY_CLIENT_SECRET` | Client Secret do Meu Pluggy |
| `PLUGGY_ITEM_IDS` | itemId do Banco do Brasil (vários separados por vírgula) |
| `PLUGGY_ALLOWED_USER_IDS` | id do seu usuário no Supabase (Authentication → Users) |

`PLUGGY_ALLOWED_USER_IDS` é obrigatório: o app tem outros usuários aprovados e
só o dono das contas pode ler esses dados.

## 4. Usar no app

Importar → escolha **Fatura do Cartão** ou **Lançamentos do Mês** → **Conectar
contas** → escolha a conta e o período → **Buscar lançamentos**. Os lançamentos
passam pela mesma tela de revisão do OFX/CSV, com possíveis duplicados já
desmarcados. No cartão, pagamentos e estornos ficam de fora.

## Sem Meu Pluggy

O importador continua aceitando o **OFX** e o **CSV** exportados pelo app ou
site do Banco do Brasil, sem nenhuma configuração.
