# Aviso remoto

O `config/app-status.json` da `main` chega a todos os apps instalados sem release nem revisão da Play. O app o busca na abertura, ao voltar ao primeiro plano e antes das verificações em segundo plano, no máximo a cada 15 minutos (ver [Dados e armazenamento](dados-e-armazenamento.md#para-o-github-aviso-remoto)). Por isso, uma mudança chega em cerca de 15 minutos a quem está com o app aberto.

- **Formato:** `config/app-status.schema.json`. A validação no app fica em `src/modules/delivery/domain/appStatus.ts`, e o teste dela confere o esquema.
- **Documento inválido:** é ignorado, e o app segue com a última cópia válida. Um aviso inválido some sozinho, sem derrubar o resto.
- **`schemaVersion`:** hoje é 1. Campos novos e opcionais não mudam a versão; outra versão faz o app ignorar o documento.

> [!CAUTION]
> Este arquivo vale na hora para todo mundo. Um `minSupportedVersion` errado pode prender alunos numa tela de bloqueio. Revise com cuidado e só mude o que você entende.

## Campos

### `notices`

Até 10 avisos no topo do Início, cada um com `id`, `level` (`info`, `warning` ou `critical`), `title` e `message`. Opcionais: `url` do "Saiba mais", `until` (data ISO 8601 em que o aviso some) e `platforms` (`android`, `ios`; sem a lista, vale para todas).

- O aluno pode dispensar cada aviso; para mostrá-lo de novo, troque o `id`.
- **Limites:** o `id` segue `^[a-z0-9][a-z0-9-]{0,63}$`, o `title` tem até 80 caracteres e a `message` até 400.
- **Texto seguro:** um título ou uma mensagem com algo que pareça endereço (o link vai só em `url`; até um ponto sem espaço depois, como "notas.Confira") ou com a palavra "senha" ou "password" descarta o aviso. O app só pede a senha na tela de Login.
- **Links:** só `https`, host em minúsculas, sem usuário nem porta, até 300 caracteres, para `uerj.br` e subdomínios, `pitrol.dev`, `github.com/pitroldev/ao-uerj-mobile-ts` e as páginas do app na Play e na App Store (`apps.apple.com/br/app/id6835308883`, com ou sem o nome do app no caminho). A lista fica em `LINK_DESTINATIONS` (`appStatus.ts`); mantenha o `pattern` de `url` no esquema igual a ela. O botão mostra o domínio antes de abrir.

### `disabledFeatures`

Marca telas do menu como indisponíveis, com um aviso no lugar do conteúdo: `notifications`, `documents`, `progress`, `graduation-plan`, `schedule-generator`, `message-board`, `subjects-taken`, `curriculum-subjects`, `universal-subjects`, `subject-search`, `teacher-search`, `companion` e `campus`. A folha "Funcionalidades exclusivas" também deixa de oferecer o que estiver desligado.

Alguns param mais que a tela:

- **`notifications`:** cancela também os lembretes de aula e para a verificação no portal e o aviso de vaga, na abertura do app ou na próxima verificação em segundo plano. Só com o lembrete de aula ligado não há verificação em segundo plano, e o cancelamento espera a abertura do app. Tudo volta quando o aluno abre o app depois da correção.
- **`companion`** oculta a tela e o convite, suspende os lembretes e interrompe a consulta do Android. A pausa do app não desfaz pedidos nem grupos no servidor.
- **`class-calendar`** não é uma tela do menu: esconde "Levar para o calendário" e para de corrigir as aulas de quem já as levou. Tirá-las continua funcionando.
- **`campus`:** para também as leituras do Agora no campus em segundo plano.
- **`seat-alerts`** não é uma tela: tira o "Avisar se abrir vaga" da página da disciplina e a lista da pesquisa, e os celulares param de ler e de mandar as vagas. Os pedidos continuam no servidor, e tudo volta quando o aluno abre o app depois da correção.
- **`class-rooms`** não é uma tela: as salas que a turma anota somem do Início, e o app para de ler e de mandar. As que o próprio aluno anotou continuam no celular dele.

### `minSupportedVersion`

Abaixo dessa versão (MAJOR.MINOR.PATCH, a do `package.json`), o app fica na tela de bloqueio com "Atualizar", mesmo sem rede, porque a cópia fica salva.

- No Android instalado pela Play, o bloqueio só aparece se a Play oferecer uma versão nova para o aparelho: abaixo da mínima, mas sem nada a instalar (rollout parcial, versão ainda não promovida, mínima errada), o app não bloqueia. No iPhone, o app pergunta à App Store a versão mais nova: o bloqueio só aparece se ela já tiver a mínima (ou mais), e o "Atualizar" abre a página do app. Sem resposta da loja (sem rede, fora dela), a versão mínima vale sozinha.
- Só suba o valor para uma versão que já esteja em produção na Play com rollout de 100% e liberada na App Store. O release publica no teste interno; antes da promoção, parte dos usuários ficaria sem ter o que instalar.
- O valor vale para as duas lojas, e a App Store costuma chegar depois, por causa da revisão da Apple. Enquanto a App Store estiver abaixo da mínima, o iPhone não bloqueia; sem rede para perguntar à loja, bloqueia, então não suba a mínima antes de a versão sair lá.

### `enrollment`

A época de inscrição: de `from` até `until` (datas ISO 8601, com o fuso, como `2026-11-03T00:00:00-03:00`), o grupo Inscrição do menu ganha a etiqueta "Época de inscrição". Fora dela, ou sem o campo, nada muda. O app ignora o campo se `until` não vier depois de `from` ou se a época passar de 60 dias.

### `terms`

As datas dos períodos letivos, do calendário acadêmico que a UERJ publica. O portal não as informa, e as [aulas no calendário do celular](funcionalidades.md#aulas-no-calendário-do-celular) dependem delas para ir até o fim do período e pular os dias sem aula. Cada período tem:

- **`period`:** como o Aluno Online escreve (`2026.2`).
- **`from` e `until`:** o primeiro e o último dia de aula (`2027-04-17`, sem hora). Os exames finais ficam de fora.
- **`breaks`:** os feriados, o recesso e as férias, com `from` e `until` (iguais num dia só). O `name` é só para quem lê o arquivo. Num feriado municipal, `city` diz a cidade: ele vale só para as aulas de lá. A cidade de cada aula sai do campus dela (`classCity`, em `src/modules/academics/domain/rules/term.ts`), e o esquema lista as que valem.

Inclua o período novo assim que o calendário dele sair. Sem ele, o app põe só as próximas 4 semanas de aula, até a data chegar. Uma mudança aqui corrige o calendário de quem já levou as aulas, na próxima abertura do app.

O app lê até 4 períodos, com até 40 `breaks` cada. Ele ignora um período com as datas trocadas, com um dia que não existe ou com mais de 300 dias, e um feriado malformado sai sozinho.

### `restaurants`

O horário do bandejão nos campi fora do Maracanã. O [Início de quem é de lá](no-campus.md#o-campus-do-aluno) mostra a refeição de agora ou a próxima do dia. O cartão some depois da última refeição, nos dias em que o bandejão não abre e nos dias sem aula de `terms`. Cada bandejão tem:

- **`campus`:** um dos campi do esquema, sem repetir. O Maracanã não entra: lá, a fila vem dos alunos, no Agora no campus.
- **`days`:** os dias em que abre (`0` é domingo).
- **`meals`:** as refeições na ordem do dia, com `name` ("Café da manhã", "Almoço" ou "Jantar"), `from` e `until` (`17:00`).
- **`note` e `url`** (opcionais): uma linha curta ("Segunda a sexta", até 40 caracteres) e a página do bandejão, que abre no toque, com os mesmos destinos do `url` dos avisos.

Inclua só o horário que a UERJ publica. Sem ele, deixe o campus de fora, e o app não mostra bandejão. Um bandejão com refeição, dia ou link inválido sai inteiro, sem derrubar o resto do arquivo.

| Campus        | Fonte                                                                                               | Conferido em |
| ------------- | --------------------------------------------------------------------------------------------------- | ------------ |
| Zona Oeste    | [Agenda da UERJ](https://www.uerj.br/agenda/evento-teste-do-ru-do-campus-zona-oeste/)               | 27/12/2026   |
| Nova Friburgo | [Site do bandejão do IPRJ](https://ru.iprj.uerj.br/), que não diz os dias: ficou de segunda a sexta | 27/12/2026   |

Falta confirmar o horário em São Gonçalo, Duque de Caxias e Resende. O site do bandejão de São Gonçalo traz um, mas está com o certificado vencido desde antes da reabertura.

### `tokenKeys`

Lista os ids (o SHA-256 do SPKI, em hex) das chaves do emissor dos tokens anônimos de aluno, que só os apps de 2.11.1 a 2.13 usam; o app atual entra com a sessão de aluno e não lê a lista.

- Esses apps só pedem tokens a uma chave da lista e, sem ela, não pedem nenhum.
- Na troca de chave, publique o id da nova antes de o servidor emitir com ela (sem isso, a reposição espera e tenta de novo depois de uma hora), e tire o da antiga quando ela vencer: os tokens dela saem do estoque.

## Endereço fixo

O URL está embutido em todo binário publicado (`src/adapters/outbound/delivery/remoteAppStatus.ts`):

```text
https://raw.githubusercontent.com/pitroldev/ao-uerj-mobile-ts/main/config/app-status.json
```

> [!WARNING]
> Não renomeie, transfira nem apague a conta `pitroldev` ou este repositório enquanto houver versões com esse endereço em uso.

## Pendência do responsável

A busca já está ativa, sem depender do DSN do Sentry. O GitHub já está na [política de privacidade](privacidade.md); falta incluí-lo na formalização da transferência internacional da LGPD.
