# GitHub: o que ligar (conferido em 12/12/2026)

Repositório `virjunior/CASA-DE-APOSTAS` (público desde 12/12/2026). Estado inicial (ainda privado) abaixo; o que foi ligado está no fim.

| Item | Estado | Grátis? | Recomendação |
| --- | --- | --- | --- |
| Dependabot alerts | desligado | sim, mesmo privado | ligar (Settings → Code security) |
| Dependabot security updates | desligado | sim | ligar |
| Secret scanning + push protection | indisponível | só público (privado: pago) | ligar quando ficar público |
| CodeQL (default setup) | desligado | só público | ligar quando ficar público |
| Proteção da `main` / rulesets | bloqueado | só público ou Pro | baixa prioridade (um só autor) |
| Actions (lint, typecheck, unit) | sem workflow | 2.000 min/mês privado | vale criar `.github/workflows/ci.yml` |
| Descrição e tópicos | vazios | sim | "Casa de apostas demo — só créditos fictícios"; nextjs, prisma, typescript, portfolio |
| Licença | todos os direitos reservados | — | ok para portfólio |
| Copilot code review | — | pago | pular |

Tornar público (Settings → General → Change visibility) destrava secret scanning, CodeQL e proteção de branch
de graça. O histórico já foi conferido sem segredo (Fase 17).

Ligado / recusado:

- 12/12/2026, pela `gh api`: Dependabot alerts e security updates ligados; descrição, homepage
  (crava-bet.vercel.app) e tópicos preenchidos.
- 12/12/2026, a pedido do usuário: **repositório público**, depois de conferir de novo o histórico (nenhuma chave,
  `.env.example` só com valores vazios/localhost, commits com e-mail noreply, nada de `.claude/`/`.vscode/`).
  Ligados: secret scanning + push protection, CodeQL (default setup), ruleset `proteger-main` (bloqueia apagar a
  `main` e force push; push direto continua liberado).
- Primeiro alerta do Dependabot: `effect` ≤ 3.22.0 (ReDoS), transitivo do `@prisma/config`. Override para
  `^3.22.1` no `pnpm-workspace.yaml`.
- Não ligados: "non-provider patterns" e "validity checks" do secret scanning (são do plano pago de Secret
  Protection); Copilot code review (pago).
