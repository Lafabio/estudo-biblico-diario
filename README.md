# Estudo Bíblico Diário • Gemini & Memória

Aplicativo web local (otimizado para PC e Tablet) para organizar a leitura diária da Bíblia com auxílio da IA Gemini, foco em **"O que isso me ensina sobre Jeová?"**, extração de contexto, personagens, lições, princípios bíblicos para tomada de decisões, memória contínua com correlações e chat interativo.

## Recursos

- **Programa Suave de Leitura em 2 Anos**: 722 dias (~1 a 2 capítulos por dia), organizado em 10 categorias temáticas com marcadores históricos/cronológicos.
- **5 Pilares do Estudo Diário (IA Gemini)**:
  1. *O que isso me ensina sobre Jeová?*
  2. Contexto histórico e propósito
  3. Personagens e suas atitudes
  4. Lições práticas
  5. Princípios bíblicos (ajuste de vida e tomada de decisões)
- **Memória Contínua & Correlações**: cada estudo e anotação alimenta sua memória local para correlacionar pensamentos e complementar reflexões.
- **Chat Interativo**: converse sobre o trecho do dia com acesso à sua memória de estudos anteriores.
- **Múltiplos Formatos de Bíblia**: importe arquivos `.pdf`, `.json`, `.csv` ou `.txt` na pasta `biblia/` ou pela interface web.

---

## Como usar (após baixar do GitHub)

### 1. Pré-requisitos
- [Node.js](https://nodejs.org/) (v20 ou superior; recomendado v24+)

### 2. Instalação
```bash
git clone <URL_DO_REPOSITORIO>
cd "estudo biblico"
npm install
```

### 3. Configurar sua própria chave da API Gemini
Cada usuário cria gratuitamente sua própria chave no Google AI Studio:
1. Acesse [https://aistudio.google.com/apikey](https://aistudio.google.com/apikey) e gere sua `GEMINI_API_KEY`.
2. Copie `.env.example` para `.env` e cole sua chave:
   ```env
   GEMINI_API_KEY=sua_chave_aqui
   ```
   *(Ou cole diretamente na aba **Bíblia & Configurações** dentro do aplicativo.)*

### 4. Colocar sua Bíblia (opcional)
- Coloque seu arquivo da Bíblia (`.pdf`, `.json`, `.csv` ou `.txt`) dentro da pasta `biblia/`, ou envie pela aba **Bíblia & Configurações**.

### 5. Iniciar e acessar no Tablet
```bash
npm start
```
- No PC: abra `http://localhost:3000`
- No **Tablet** (mesmo Wi-Fi): abra o endereço exibido no terminal (ex: `http://192.168.x.x:3000`) e adicione à tela inicial.

---

## Deploy permanente na nuvem (Vercel + Supabase) — ideal para Celular e Tablet

1. **Crie um projeto gratuito no [Supabase](https://supabase.com):**
   - Abra **SQL Editor** e execute o script [`supabase/schema.sql`](supabase/schema.sql).
   - Em **Project Settings → API**, copie `Project URL` (`SUPABASE_URL`) e `service_role` key (`SUPABASE_SERVICE_ROLE_KEY`).
2. **Publique na [Vercel](https://vercel.com/new):**
   - Importe o repositório `Lafabio/estudo-biblico-diario`.
   - Adicione as variáveis de ambiente `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` (e opcionalmente `GEMINI_API_KEY`).
   - Clique em **Deploy**.
3. **No Celular ou Tablet:**
   - Abra o link `https://...vercel.app`, vá em **Bíblia & Configurações**, cole sua `GEMINI_API_KEY` (fica salva no seu navegador) e importe sua Bíblia!

---

## Deploy rápido no Render (alternativa)

1. Acesse [https://render.com/deploy?repo=https://github.com/Lafabio/estudo-biblico-diario](https://render.com/deploy?repo=https://github.com/Lafabio/estudo-biblico-diario)
2. Crie/entre com sua conta gratuita no Render (conectada ao GitHub).
3. Informe sua `GEMINI_API_KEY` (ou configure depois na aba **Bíblia & Configurações** do próprio app).
4. Após o deploy, abra o link `https://...onrender.com` no navegador do celular ou tablet e toque em **"Adicionar à tela inicial"**.

> **Privacidade**: os arquivos `.env`, `data/` (seus estudos, anotações e histórico de chat) e `biblia/` estão no `.gitignore` para nunca expor sua chave de API ou anotações pessoais no GitHub.
