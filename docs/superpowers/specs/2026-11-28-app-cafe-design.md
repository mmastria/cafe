# App de receitas de café coado: documento de design

Data: 2026-11-28. Estado: aprovado em 2026-11-28.
Referência visual aprovada: https://claude.ai/artifact/UxT93xZSHsKgHukxE2nS3r

Itens marcados com **(proposta)** foram decididos por mim e podem ser mudados.

## Para quê
Cadastrar receitas de café coado e prepará-las seguindo um cronômetro que avisa cada etapa, no iPhone e no Android, sem conta de desenvolvedor.

## Não faz parte
- Espresso ou outros métodos.
- O "Café exemplo B" do protótipo.
- Loja de apps, login próprio, sincronização entre aparelhos.
- Exportar e importar cafés (sem cópia de segurança: se os dados do navegador forem apagados, os cafés se perdem).
- Seria um fracasso: perder cafés cadastrados, ou o app não avisar a troca de etapa.

## Caminhos considerados
| Caminho | A favor | Contra |
|---|---|---|
| **App web publicado como artifact (escolhido)** | mesmo fluxo do app do cubo, sem custo, um código para os dois celulares | sem garantia de uso offline; abre dentro do claude.ai; dados no navegador |
| App web no GitHub Pages | tela cheia, offline, dados mais seguros | exige repositório e envio ao GitHub |
| App nativo (Flutter) | melhor controle de som e tela | no iPhone expira em 7 dias; no Android exige verificação ou instalação avançada |

## Forma
- Um único arquivo HTML com CSS e JavaScript, sem bibliotecas **(proposta)**.
- Artifact novo, separado do artifact do cubo. Sem `capabilities`.
- Nasce privado: abre no celular com o login do claude.ai. Para abrir sem login, o dono torna público no menu Compartilhar.
- Interface em português, pensada para celular.

## Telas

### Início
Engrenagem (Configurações) e um botão de largura total por café, com o nome. Café Especial primeiro; os demais na ordem de cadastro **(proposta)**. Tocar abre o Preparo.

### Configurações
Lista de cafés (nome, g de café e ml de água); tocar abre o Cadastro. Botão "+ Novo café".

### Cadastro
Campos: nome, moedor (Timemore C3 ou Bravitto), voltas, index, café (g), etapas.
Cada etapa tem água (g) e duração (s). Calculados e não editáveis: início, água acumulada, água total (ml = soma das gramas), tempo total (soma das durações).
Adicionar e remover etapas. "Salvar" e "Cancelar" (descarta). Café novo começa em branco, sem moedor escolhido **(proposta)**.

Regras para salvar (novo ou alteração):
- nome preenchido; moedor escolhido;
- voltas e index preenchidos, inteiros, 0 ou mais;
- café (g) maior que 0;
- ao menos uma etapa, e **todas** as linhas completas: água maior que 0 e duração inteira maior que 0 **(proposta)**.

O que faltar aparece indicado na tela e nada é salvo.

Exclusão: botão "Excluir café" no Cadastro, com confirmação **(proposta)**. Não existe no Café Especial, que pode ser alterado, inclusive o nome, mas nunca excluído.

### Preparo
Nome, g de café, ml de água, moedor e moagem; cronômetro em um quadro com "meta m:ss" no canto inferior direito; etapa atual (quanto despejar, até quanto na balança, progresso, tempo para a próxima); lista de etapas; um botão.

Botão: **Iniciar** → rodando mostra **Parar** → parado mostra **Zerar** → volta a Iniciar. Sem pausa.

- Minutos e segundos, nunca horas. Para em 999:59.
- O tempo é medido pelo relógio do aparelho, não pela contagem de atualizações da tela.
- Ao passar da meta, continua contando até Parar.
- Sair da tela para o cronômetro e os sons **(proposta)**.

Avisos:
| Momento | Som | Visual |
|---|---|---|
| toque em Iniciar | 1 bipe curto | nenhum |
| 3 s antes do fim de cada etapa | 2 bipes curtos | 2 pulsos vermelhos |
| fim de cada etapa | 1 bipe longo (1 s) | pulso preto de 1 s |
| meta (fim da última) | 2 bipes longos, no lugar do bipe único | 2 pulsos pretos |

Etapa com 3 s ou menos não tem os bipes curtos **(proposta)**.

## Dado inicial: Café Especial
Timemore C3, 1 volta, index 20, 18 g, 240 ml.
| Etapa | Água (g) | Duração (s) | Início |
|---|---|---|---|
| 1 | 60 | 45 | 0:00 |
| 2 | 60 | 45 | 0:45 |
| 3 | 60 | 45 | 1:30 |
| 4 | 60 | 45 | 2:15 |

Tempo total 3:00 (a etapa 4 foi ajustada de 55 para 45 s por comentário no protótipo).

## Salvar os cafés
- No navegador (`localStorage`), com número de versão do formato.
- O Café Especial é criado só quando ainda não há dados.
- Se não for possível ler ou gravar, o app avisa; nunca finge que salvou nem sobrescreve dados que não conseguiu ler.
- Publicar uma versão nova no mesmo artifact mantém os dados.

## Tela acesa e som
- Tela acesa enquanto o Preparo estiver aberto **(proposta: não no app todo)**, pedindo de novo ao voltar ao app.
- Som: **só toca com o celular fora do modo silencioso**. Testado no iPhone em 2026-11-28 e aceito pelo usuário; o app não tenta contornar (os pulsos visuais continuam no silencioso).
- Se o aparelho recusar a tela acesa, mostrar um aviso.
- Vale com o app aberto na frente; não com ele minimizado ou o celular bloqueado.

## Primeiro passo da construção: teste no iPhone
Antes do resto, publicar uma página mínima com um botão que toca os bipes e mantém a tela acesa, e testar no iPhone com a chave no silencioso (e no Android). Já conferido: o quadro do claude.ai permite `screen-wake-lock` e `autoplay`. Resultado (2026-11-28): tela acesa funcionou; som só fora do silencioso, aceito.

## Como saber que ficou pronto
- Café cadastrado continua lá depois de fechar e reabrir.
- Não é possível salvar incompleto nem excluir o Café Especial.
- No iPhone, fora do silencioso: bipes e pulsos nos momentos da tabela e tela sem apagar durante um preparo inteiro.

## Fica a cargo de quem constrói
Organização interna do código, testes das regras de cálculo e validação, detalhes visuais não definidos pelo protótipo.
