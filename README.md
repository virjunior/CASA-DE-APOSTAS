# Crava Bet — casa de apostas de demonstração

Peça de portfólio: plataforma de apostas esportivas **só com créditos fictícios**, sem valor real.
Plano e decisões em [docs/](docs/). README completo, com prints, na fase 17.

## Rodar localmente

Requer Node 20.19+ e pnpm.

```bash
cp .env.example .env
pnpm install
pnpm db:up        # Postgres local (embedded-postgres), sem Docker
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Verificação: `pnpm lint && pnpm typecheck && pnpm test && pnpm e2e`.

## Licença

Todos os direitos reservados. O código está público só para consulta; copiar ou reutilizar exige autorização
por escrito. Ver [LICENSE](LICENSE).
