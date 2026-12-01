# 🦉 CorujãoCS Universal

**PT** · [EN below](#english)

Biblioteca de atendimento ao cliente que roda **offline, num único arquivo HTML**. Modelos de resposta com busca tolerante a erros, analisador de conversa local (sem IA externa e sem internet), revisor de mensagens antes de enviar, calculadora de prazos em dias úteis, montador de fechamento, anotação padronizada, árvores de decisão para telefone e uma coruja que evolui conforme você usa.

O motor é **neutro**: todo o conteúdo vem de **pacotes JSON**. Qualquer empresa pode plugar as próprias respostas, regras e prazos sem mexer no código.

![Analisar conversa](docs/prints/02-analisar.png)

## Como usar

1. Baixe `dist/corujaocs-universal.html`.
2. Dê dois cliques. Pronto: abre no navegador, sem instalar nada e sem internet.

Tudo o que você salva (favoritos, nome, pacotes importados, progresso da coruja) fica **só no seu navegador** (`localStorage`). Nada é enviado para lugar nenhum.

## O que tem dentro

| Aba | Para que serve |
|---|---|
| 💬 **Modelos** | 42 respostas prontas (chat, e-mail e telefone), com favoritos, "mais usados" e busca que aceita erro de digitação (`reenbolso` acha `reembolso`). Campos como `[NÚMERO DO PEDIDO]` abrem um formulário antes de copiar. |
| 🔎 **Analisar conversa** | Cole a mensagem do cliente: o app identifica o tema (TF-IDF + sinônimos + frases-gatilho), detecta sinais de cliente irritado, sugere os modelos e monta a resposta completa (saudação + solução + encerramento). |
| ✅ **Revisar antes de enviar** | Aponta variável esquecida, CAIXA ALTA, promessa que você não controla, prazo vago ("em breve"), gerundismo, "calma", pedido de senha, promessa de indenização. Dá uma nota de 0 a 100. |
| ⏱️ **Prazos** | Converte prazo em data pulando fins de semana e feriados nacionais (Páscoa, Carnaval e Corpus Christi calculados por algoritmo) e gera a frase pronta. |
| 🎯 **Fechamento** | 5 perguntas (recontato? resolvido? prazo informado?...) e o app monta o encerramento certo. |
| 📝 **Anotação** | Registro padronizado do atendimento para o próximo atendente entender em 10 segundos. |
| 📞 **Telefone** | Árvores de decisão clicáveis e scripts de fala. |
| ⚖️ **Direito do consumidor** | 12 artigos do CDC (Lei nº 8.078/1990) copiados do texto oficial do Planalto, com resumo em linguagem simples. |
| 📦 **Pacotes** | Instale, desative, exporte ou remova pacotes. O validador explica o erro antes de instalar. |
| 🦉 **Minha coruja** | XP e penas por usar as ferramentas (com limite diário, para não virar "farm"), loja de cores e conquistas. |
| ⚙️ **Ajustes** | Seu nome (substitui `[SEU NOME]`), concordância obrigado/obrigada, idioma **PT / ES / EN**, 5 temas (incluindo alto contraste), backup. |

| | |
|---|---|
| ![Revisar](docs/prints/03-revisar.png) | ![Prazos](docs/prints/04-prazos.png) |
| ![Telefone](docs/prints/05-telefone.png) | ![Coruja](docs/prints/07-coruja.png) |
| ![Pacotes](docs/prints/06-pacotes.png) | ![Fechamento](docs/prints/10-fechamento.png) |

## Pacotes de conteúdo

Vêm três pacotes de fábrica:

- **`geral`**: 35 modelos genéricos de atendimento em PT, ES e EN (saudação, empatia, atraso, "consta entregue", troca e devolução, defeito, reembolso, cobrança indevida, cancelamento, LGPD, cliente irritado, encerramento), 12 regras do revisor, 5 prazos legais e 2 árvores de telefone.
- **`cdc-brasil`**: trechos literais do Código de Defesa do Consumidor, conferidos em [planalto.gov.br](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm) em 01/12/2026.
- **`exemplo-cajuina`**: uma loja de calçados **fictícia** com política própria (primeira troca grátis em 30 dias, clube de pontos, cupons). Mostra como uma empresa pluga o próprio conteúdo.

### Criar o seu pacote

Na aba **Pacotes**, clique em **Baixar modelo de pacote**, edite e importe. Formato resumido:

```json
{
  "pack": "minha-empresa",
  "titulo": "Minha Empresa",
  "categorias": [{ "id": "frete", "icone": "📦", "nome": { "pt": "Frete", "en": "Shipping" } }],
  "modelos": [{ "id": "me-1", "categoria": "frete", "canal": "chat",
                "titulo": "Frete grátis", "texto": "[Nome], o frete é grátis acima de R$ [VALOR]." }],
  "frases": [{ "categoria": "frete", "gatilhos": ["quanto custa o frete"] }],
  "sinonimos": { "pt": { "entrega": "frete" } },
  "revisor": [{ "id": "r1", "nivel": "alto", "padrao": "frete gr[aá]tis sempre", "rotulo": "Promessa de frete" }],
  "prazos": [{ "id": "p1", "titulo": "Postagem", "dias": 2, "tipo": "uteis", "frase": "Seu pedido é postado em {0}, até {1}." }],
  "arvores": [], "leis": [], "remover": ["id-de-outro-pacote"]
}
```

Qualquer campo de texto aceita string simples ou `{ "pt": "...", "es": "...", "en": "..." }`. Pacotes importados com o mesmo `id` de modelo sobrescrevem o anterior, e `remover` esconde itens de outros pacotes.

## Para desenvolver

```bash
node tools/build.mjs     # valida os pacotes, gera packs/packs.js e dist/corujaocs-universal.html
node --test tests/       # 14 testes do motor (busca, analisador, revisor, feriados, pacotes)
python tools/serve.py    # servidor local sem cache (opcional; index.html também abre direto)
```

```
index.html          interface (abre direto no navegador)
css/app.css         estilos e temas
js/engine.js        motor puro, sem DOM: busca, TF-IDF, revisor, dias úteis, validação de pacotes
js/i18n.js          textos da interface em PT / ES / EN
js/game.js          coruja, XP, loja e conquistas
js/app.js           telas
packs/*.json        conteúdo
tools/build.mjs     gera o arquivo único em dist/
tests/              testes com node:test
```

Sem dependências, sem framework, sem build obrigatório.

## Aviso

Os modelos são genéricos e servem de ponto de partida. Adapte à política da sua empresa. Os resumos do CDC são explicações simples e não substituem orientação jurídica.

Licença: código MIT, conteúdo dos pacotes CC BY 4.0. Feito por Mateus Rebouças.

---

<a id="english"></a>
## 🇺🇸 English

**CorujãoCS Universal** is an **offline, single-file** customer service library. Template replies with typo-tolerant search, a local chat analyzer (no external AI, no internet), a "review before sending" checker, a business-day deadline calculator, a closing builder, standard case notes, phone decision trees, and an owl that levels up as you work.

The engine is **content-neutral**: everything comes from **JSON packs**, so any company can plug in its own replies, rules and deadlines without touching the code.

![Analyze chat](docs/prints/09-analyze-en.png)

**How to use:** download `dist/corujaocs-universal.html` and double-click it. All data stays in your browser's `localStorage`.

**Highlights**
- **Analyze chat:** TF-IDF scoring + synonyms + trigger phrases pick the topic, flag upset customers and assemble a full reply (greeting + solution + closing).
- **Review before sending:** flags unfilled `[VARIABLES]`, ALL CAPS, promises you do not control, vague timelines, blaming the customer, asking for passwords; scores the message 0–100.
- **Deadlines:** skips weekends and Brazilian national holidays (Easter-based dates computed by algorithm) and writes the sentence for you.
- **Packs:** install, validate, disable, export. Fields can be plain strings or `{pt, es, en}`.
- **Interface in Portuguese, Spanish and English**, 5 themes including high contrast.
- **Owl gamification:** XP with a daily cap, shop, achievements.

**Built-in packs:** `geral` (35 generic templates in PT/ES/EN, 12 reviewer rules, 5 legal deadlines, 2 phone trees), `cdc-brasil` (verbatim excerpts of Brazil's Consumer Protection Code from the official government site) and `exemplo-cajuina` (a **fictional** shoe store showing how a company adds its own policies).

**Develop:** `node tools/build.mjs` builds `dist/`, `node --test tests/` runs 14 engine tests. No dependencies, no framework.

License: MIT for code, CC BY 4.0 for pack content. Made by Mateus Rebouças.
