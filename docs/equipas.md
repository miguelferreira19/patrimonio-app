# Equipas

Como se trabalha nesta app quando o pedido toca em vários ecrãs. Vale para as 47 melhorias e para o que vier a seguir.

## Quem faz o quê
- **Coordenação técnica**: desenha, faz a base comum, fecha a divisão de ficheiros, junta tudo, verifica e lança.
- **Chefe de equipa** (uma conversa por equipa): lê o pedido, escreve o plano de cada número, entrega o trabalho pesado a agentes, revê o código linha a linha e responde pela qualidade.
- **Construtor** (`.claude/agents/construtor.md`, Sonnet): escreve código num conjunto fechado de ficheiros.
- **Verificador** (`.claude/agents/verificador.md`, Sonnet): tenta partir o que foi feito. Só lê.

Pedido pequeno (um ecrã, poucos ficheiros): uma conversa só, sem equipas.

## Donos dos ficheiros
Um ficheiro tem um dono. Quem precisa de mudar um ficheiro de outro pede ao dono, com a mudança exata.
Os testes de um módulo são de quem tem o módulo. Um ficheiro novo fica na pasta da equipa.
**Um ficheiro que não esteja nesta tabela é da coordenação.**

| Equipa | Pasta e porta | Ecrãs (`src/app/(app)`) | Componentes | `src/lib/portfolio` |
|---|---|---|---|---|
| Início | `.worktrees/inicio` · 3001 | `page`, `loading`, `tarefas` | `inicio/`, `calendario/`, `graficos/barras-mes` | `agenda`, `calendario`, `antecipar`, `semana`, `quem-deve`, `entradas`, `mes`, `recolha*` |
| Rendas | `.worktrees/rendas` · 3002 | `rendas/`, `inquilinos/`, `contratos`, `carta/`, `cartas/`, `carteira`; `src/app/api/minuta` | `rendas/`, `inquilino/`, `cartas/`, `faixa/`, `gestao/forms`, `gestao/operacional`, `registar-pagamento`, `papel-impresso`, `print-button` | `rendas`, `cartas`, `carta-sugerida`, `cobrar`, `inquilinos`, `operacional`, `atualizacao-load`, `gestao-load`; `src/lib/minutas*`, `docx`, `gestao` |
| Imóveis | `.worktrees/imoveis` · 3003 | `imoveis/`, `fracoes/`, `arquivo`, `documentos` | `imoveis/`, `fracao/`, `documentos/`, `graficos/mapa-areas` | `imoveis`, `valor`, `mapa`, `problemas*`; `src/lib/documentos` |
| Finanças | `.worktrees/financas` · 3004 | `financas/`, `impostos`, `dinheiro`, `relatorios`; `src/app/api/irs` | `financas/`, `impostos/`, `ano/`, `rentabilidade/`, `charts`, `graficos/halteres` | `baratas`, `dependencia`, `poupanca`, `rentabilidade`, `financas-load`, `ano`, `conselhos`, `futuro`, `renda`, `ambito`; `src/lib/irs` |
| Mais | `.worktrees/mais` · 3005 | `mais`, `senhorios`, `saude/`, `admin/` (menos `catalogo`), `controlo/`; `src/app/api/pesquisa` | `ajuda`, `pesquisa`, `controlo/`, `gestao/recibos`, `importar/`, `mais/`, `senhorios/`, `saude/` | `pesquisa`; `src/lib/controlo*`, `health` |

**Só a coordenação muda:** `components/kit/`, `ui.tsx`, `forms.tsx`, `folha.tsx`, `modal.tsx`, `esqueleto.tsx`, `shell.tsx`, `destinos.ts`, `botao-feito.tsx`, `ensaio.cjs`, `carregar.cjs`, `graficos/ensaio.cjs`, `admin/catalogo`, `globals.css`, `next.config.ts`, `package*.json`, `tsconfig*`, `scripts/`, `supabase/`, `CLAUDE.md`, `docs/equipas.md`, `lib/actions/`, `lib/supabase/`, e em `lib`: `monthcell`, `arrears`, `rent`, `calc`, `format`, `types`, `papeis`, `validar`; em `lib/portfolio`: `snapshot`, `load`, `index`, `feito`, `contagens`, `nomes`, `insights`, `predios`, `risk`, `graficos`, `ativo-ensaio`.

Uma função que outra equipa já usa não muda de nome nem de tipo sem avisar: `git grep` antes de mexer. Acrescentar um campo opcional pode-se.

## Regras que não se negoceiam
1. **A app de desenvolvimento escreve na base de produção.** No browser só se lê. Nunca carregar em Feito, Desfazer, Descarregar, Imprimir, Guardar, Registar, Apagar ou "gerar todas". O que escreve prova-se com dados sintéticos nos testes.
2. Dados pessoais nunca saem da pasta `dados/`, e essa pasta não se abre nem se copia. Nada de nomes, NIF, moradas ou valores reais em código, testes, commits, mensagens ou capturas.
3. Nenhuma equipa faz push, deploy, merge ou SQL. Commits só no ramo local da equipa.
4. Um número, uma definição. Se o número já existe em `lib/portfolio`, usa-se; não se volta a calcular no ecrã.
5. Sem dependências novas. Ficheiros até 400 linhas, funções até 50, páginas até 200.
6. Nunca `npm run build` com o `dev` da mesma pasta ligado. Parar só os programas que a própria equipa abriu.

## Como fica bem feito
- Português de Portugal, frases curtas, sem travessões nem emojis. Um número, um nome, uma ação.
- Resposta primeiro, explicação em `<details>` "Detalhes". O que está vazio ou a zero não aparece.
- Laranja (`perda`) só para dívida; azul (`futuro`) para o que há de vir; tracejado para o que não se sabe.
- 375 px sem scroll horizontal, toque de 44 px, claro e escuro, teclado e leitor de ecrã.
- Ecrã de duas colunas: pôr `data-largo` no elemento de fora (página e `loading`) e a moldura alarga no computador. Os outros ecrãs não mudam.
- `Money`, `Figure`, `monthLabel` e as primitivas de `kit/`. Nenhuma primitiva paralela.
- Nomes curtos só em listas. Cartas, recibos e impostos levam sempre o nome completo.
- Os papéis contam: viewer só lê, gestor não administra. O botão esconde-se e a ação recusa.

## Ciclo de cada número
1. O chefe lê o código que o número toca e escreve o que muda, em que ficheiros, e o que prova que ficou bem.
2. Entrega a construtores, com ficheiros disjuntos. Dois agentes nunca no mesmo ficheiro.
3. Testes no módulo ou no `.check.cjs` da área, a falhar antes e a passar depois.
4. O chefe lê o diff todo. O verificador tenta parti-lo.
5. Browser em leitura: 375 px e computador, claro e escuro, admin, com dados e vazio.
6. Commit pequeno, com o número: `feat(rendas): n.º 16, barra com contagem e valor`.

## Testes
Na pasta da equipa, em Git Bash:

    npx tsc --noEmit
    npm run check
    npm run dev -- -p 3002

Os checks de ecrã correm quatro de cada vez. Para um só: `node src/components/rendas/rendas.check.cjs`.

## Vez no computador
O computador não aguenta cinco equipas a testar ao mesmo tempo. No máximo dois servidores `dev` e um `npm run check` completo de cada vez.
- Tirar a vez com `mkdir` em `.worktrees/`: `.vez-browser-1` ou `.vez-browser-2` para o `dev`, `.vez-testes` para os testes completos e o `build`. Se o `mkdir` falhar, está ocupada: esperar.
- Pôr lá dentro um ficheiro com o nome da equipa e a hora. Apagar a pasta no fim, e só a própria.
- Desligar o `dev` assim que se acaba de ver ecrãs. Pelo meio, correr só os testes da área.

## Entrega
Uma mensagem à coordenação com: ramo e último commit; cada número com "feito" ou o que falta; pedidos a ficheiros de outros; o que se verificou e como; o que não se conseguiu verificar. Nada de "deve funcionar".

## Preparar uma pasta nova
    git worktree add .worktrees/<equipa> -b equipa/<equipa> <commit da base>
    cd .worktrees/<equipa> && npm ci
Criar lá um `.env.local` só com `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY`, sem os mostrar. Não copiar `dados/`.
No fim, com tudo junto: `git worktree remove .worktrees/<equipa>`.
