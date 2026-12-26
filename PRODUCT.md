# Product

<!-- impeccable:product-schema 1 -->

## Platform

android

## Users

Estudantes de graduação da UERJ que já usam o Aluno Online (AO), o portal acadêmico oficial. Abrem o app no celular, muitas vezes de pé, no corredor, no ônibus ou entre uma aula e outra, para responder perguntas rápidas: "qual é a próxima aula e em que sala?", "saiu a nota da P2?", "consegui vaga na inscrição (RID)?", "quanto falta para eu me formar?". Em épocas de inscrição usam o app com mais calma, para planejar a grade do próximo período.

## Product Purpose

Aplicativo não oficial e de código aberto (GPLv3) que traduz o Aluno Online em uma interface móvel legível. Consulta notas do período, grade semanal de horários, RID parcial, histórico, currículo, disciplinas universais e detalhes de disciplinas e turmas. Acrescenta o que o portal não tem: progresso no currículo e evolução do CR, plano até a formatura, quanto falta na PF com simulação do CR, controle de faltas, datas de provas e trabalhos com lembretes, gerador de grades de horário, aviso quando abre vaga numa turma lotada, mural de mensagens por turma e mapa offline do campus, além de notificações, widgets e atalhos. O sucesso é o aluno nunca precisar abrir o portal no navegador do celular.

## Positioning

Não é o app da UERJ; é o app que os alunos gostariam que a UERJ tivesse feito. Lê o portal real com a conta do próprio aluno, guarda os últimos dados para uso offline e cria ferramentas próprias (gerador de grade, progresso, plano até a formatura, PF e faltas, mural) em cima dele.

## Operating Context

- Login com matrícula e senha do Aluno Online; recuperação de senha leva ao portal oficial.
- Vocabulário próprio da UERJ que deve permanecer intacto: tempos M1–M6, T1–T6, N1–N5; períodos no formato 2025.1; P1, P2, PF e Média; RID parcial (vagas solicitadas/oferecidas e posição na fila); disciplina Obrigatória, Eletiva Restrita, Eletiva Definida e Universal; códigos de disciplina como IME02-01388; ementa no ementário da UERJ.
- O portal fica bloqueado ou instável com frequência; o app deve mostrar dados salvos, avisar que estão desatualizados e permitir tentar de novo.
- Mural: mensagens por disciplina, turma e período, com nome do autor, para trocar links de grupos, materiais e datas de prova.
- Gerador de grade em 3 passos: disciplinas (do currículo e eletivas universais, com as turmas buscadas ao marcar), horários (os ocupados e o horário de almoço) e grades (geradas ao chegar, com os ajustes de limite de disciplinas, do que mais importa e das turmas, e compartilhadas como imagem, o mesmo pôster da grade do período).

## Capabilities and Constraints

- React Native 0.88 (nova arquitetura, React Compiler) com styled-components; Android publicado na Google Play, build iOS existe mas é secundário.
- Rotas atuais: Início, Meu Progresso, Plano até a formatura, Emissão de Documentos, Gerador de Grade, Mural de Mensagens, Disciplinas Realizadas, Disciplinas do Currículo, Disciplinas Universais, Pesquisa de Disciplinas, Mapa, Notificações, Sobre, além de Login e Carregamento.
- Notificações são opt-in por tipo: lembrete antes da aula (grade salva, sem portal) e avisos do Aluno Online (nota, RID parcial, resultado da inscrição e documento perto de vencer), com verificação a cada 4 horas fora do horário noturno. Os lembretes das provas e trabalhos anotados são escolhidos em cada avaliação. No iPhone há só os lembretes: a verificação em segundo plano é do Android.
- Os widgets "Próxima aula" e "Hoje" mostram a grade salva na tela inicial, e o ícone do app tem atalhos para Próxima aula, Notas, Mapa e Documentos (no iPhone, também App Intents para a Siri e o Atalhos). Nenhum deles acessa o portal.
- O quadro de notas diz quanto falta na PF pela regra do regime de créditos (Deliberação nº 33/1995, art. 95) e simula a média final e o CR aproximado. O aluno marca as próprias faltas na agenda e vê quanto ainda pode faltar; elas ficam só no aparelho, porque o portal não mostra a frequência do período em curso. Também anota as datas de provas e trabalhos, que aparecem no Início, na semana e no quadro de notas até a nota sair, também só no aparelho.
- O Plano até a formatura distribui as obrigatórias que faltam pelos próximos períodos, com os pré-requisitos da Pesquisa de Disciplinas (lidos uma vez e guardados por versão curricular), os gargalos, a formatura escolhida (cada data com a menor carga de disciplinas por período que chega lá) e o prazo máximo da Síntese da Formação. É uma estimativa: não conhece vagas, horários nem a oferta de cada período.
- Navegação por menu lateral (drawer), como hoje; todas as rotas continuam acessíveis por ele.
- O app precisa oferecer tema claro e escuro.
- Estados obrigatórios em cada tela de dados: carregando, vazio, erro com nova tentativa, portal bloqueado, sem conexão com dados salvos e atualizando.
- O CR exibido é aproximado (cálculo próprio); a interface não deve apresentá-lo como oficial.

## Brand Commitments

- Nome "AO UERJ" e o logo AO (`src/assets/AO_Logo.svg`) permanecem.
- O redesenho é uma evolução do visual atual, não uma troca de identidade: cores próximas às da UERJ (azul-marinho institucional `#003468` e seus azuis), cabeçalho azul com menu, título e logo AO, painel de conteúdo claro com o canto superior esquerdo bem arredondado sobre o azul, e cards com um canto reto (superior direito).
- Tom: português brasileiro direto e próximo do aluno, sem jargão de marketing.

## Evidence on Hand

- Fixtures sintéticas de parser em `src/adapters/outbound/aluno-online/__fixtures__/`.
- Não há depoimentos, número de usuários, avaliações ou parcerias confirmados; não inventar.
- Desenvolvedor: Petro Cardoso; repositório público no GitHub (pitroldev/ao-uerj-mobile-ts).

## Product Principles

1. A resposta vem antes da navegação: a informação do momento (próxima aula, nota nova, posição no RID) aparece sem toques extras.
2. Dado salvo é melhor do que tela vazia; a idade do dado fica sempre visível.
3. Fala a língua da UERJ: tempos, períodos, códigos e tipos de disciplina aparecem como o aluno já conhece.
4. Planejar é uma conversa: o gerador guia em poucos passos, mostra o efeito de cada escolha na hora e diz por que uma disciplina ficou de fora.
5. Honestidade sobre a origem: não oficial, CR aproximado, falhas do portal assumidas com clareza.

## Accessibility & Inclusion

Uso ao ar livre e em movimento: contraste alto, alvos de toque de pelo menos 48dp, texto que respeita o tamanho de fonte do sistema e cor nunca como único sinal de status (aprovado, reprovado, vagas).
