# FinançaPro — Controle Financeiro Pessoal (PWA + IA + Turso)

Aplicação web responsiva e **PWA instalável** para controle financeiro pessoal com sincronização automática entre PC e celular via **Turso** + **Vercel Serverless**.

## Recursos
- **Entradas & Saídas rápidas** com 14 categorias clicáveis (Mercado, Alimentação, Internet, Celular, Cartão de Crédito, Gastos Pessoais, Moradia, Energia & Água, Transporte, Saúde, Lazer, Educação, Investimentos e Outros).
- **Gráficos interativos** (Fluxo Mensal 6 meses, Donut por Categoria clicável, Curva de Previsão IA).
- **Previsor de Gastos com IA** (motor estatístico offline + simulador de economia + integração opcional com Google Gemini).
- **Virada de mês em 1 clique** (*Repetir contas fixas*) + **Saldo Acumulado**.
- **PWA offline-first** com IndexedDB + LocalStorage + sincronização em nuvem no **Turso**.

## Deploy na Vercel (com Token Protegido)
1. Importe este repositório na **Vercel** (Framework Preset: `Other`, sem comando de build).
2. Em **Settings → Environment Variables**, configure:
   - `TURSO_DATABASE_URL`: URL do seu banco (`libsql://...turso.io`)
   - `TURSO_AUTH_TOKEN`: Auth Token do Turso
   - `APP_ACCESS_PIN`: *(opcional, recomendado)* PIN pessoal para proteger o acesso ao app
3. Faça o **Deploy** e abra no PC e no celular (instale na tela inicial como app).
