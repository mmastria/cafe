# Cafés compartilhados: documento de design

Data: 2026-11-29. Estado: aguardando aprovação.
Muda o design de 2026-11-28 em um ponto: os cafés deixam de ser só do aparelho.

Itens marcados com **(proposta)** foram decididos por mim e podem ser mudados.

## Para quê
Quem abrir https://mmastria.github.io/cafe/ vê os mesmos cafés. Só o dono cadastra, altera e exclui. Os demais consultam e preparam.

## Não faz parte
- Cafés próprios de visitantes.
- Servidor próprio, banco externo ou botão "Entrar com GitHub".
- Gravar o token no navegador.
- Edição sem internet.

Seria um fracasso: perder cafés já cadastrados num aparelho; alguém além do dono conseguir gravar; o app dizer que salvou sem ter salvado.

## Caminhos considerados
| Caminho | A favor | Contra | |
|---|---|---|---|
| `cafes.json` no repositório `cafe` | um lugar só | o token também permite alterar o código; cada gravação republica o site | **escolhido pelo dono** |
| Repositório de dados separado | token só alcança os dados | dois repositórios | |
| Copiar e colar no site do GitHub | nenhum token no app | trabalhoso no celular | |

Autenticação: token pessoal guardado no gerenciador de senhas do aparelho (escolhido). Guardado no app, ou protegido por passkey, ficaram de fora. "Entrar com GitHub" exigiria um servidor.

## Dados
- Arquivo `cafes.json` na raiz do repositório: `{ "version": 1, "updatedAt": "<ISO>", "coffees": [...] }`, com os cafés no formato atual. Começa só com o Café Especial **(proposta)**.
- O build copia o arquivo para junto da página; o app o lê do próprio site, sem token e sem limite de consultas **(proposta)**.
- O app guarda uma cópia da lista publicada para funcionar sem internet, em chave nova. Entre a cópia e o arquivo lido, vale o `updatedAt` mais recente.
- A chave antiga (`cafe.v1`), com os cafés de cada aparelho, **não é apagada nem sobrescrita**.
- Arquivo ou cópia em formato desconhecido não é usado nem sobrescrito; o app avisa.

## Entrar nas Configurações
- A engrenagem aparece para todos e abre uma tela com um campo de senha e o botão "Entrar".
- O formulário tem o usuário `mmastria` em um campo **que não aparece na tela**, mas existe na página (escondido por CSS, não `type="hidden"`, que os gerenciadores ignoram). Marcações `autocomplete="username"` e `"current-password"`.
- Ao entrar, o app pergunta ao GitHub de quem é o token e só aceita o do dono. A proteção de verdade é o GitHub recusar a gravação de quem não pode.
- O token fica só na memória: recarregar ou fechar o app o descarta. Há um botão "Sair" **(proposta)**.
- Token errado, vencido ou sem internet: mensagem na tela, sem entrar.
- Token: *fine-grained*, só o repositório `mmastria/cafe`, permissão Contents (leitura e escrita), com validade.

## Salvar e excluir
- Antes de gravar, o app lê a versão atual pela API do GitHub e aplica só a alteração feita, para não apagar o que outro aparelho salvou.
- Cada gravação é um commit em `cafes.json` na `main`. Se o GitHub recusar (sem permissão, conflito, sem rede), o app avisa e mantém o que foi digitado na tela.
- Depois de gravar, o aparelho do dono mostra a lista nova na hora; os outros, em cerca de um minuto, ao reabrir o app.
- As regras de validação e a proteção do Café Especial contra exclusão continuam.

## Cafés que já estão no aparelho
Ao entrar nas Configurações, se o aparelho tiver cafés na chave antiga que não existem na lista publicada (ou o Café Especial alterado), o app mostra quais são e oferece "Publicar" ou "Ignorar" **(proposta)**. Nada é enviado sem o toque em "Publicar". Depois de qualquer das duas respostas, a oferta não se repete naquele aparelho, para uma cópia antiga não sobrescrever uma edição mais nova. Antes disso, esses cafés não aparecem no Início **(proposta)**.

## O artifact do claude.ai
Não é mais atualizado: continua como está, com os próprios cafés. Lá não há como falar com o GitHub **(proposta)**.

## Primeiro passo: teste nos aparelhos
Publicar uma página mínima no mesmo site, com o formulário acima, e testar no iPhone e no Android, no navegador e na Tela de Início, com um valor de teste (não o token):
1. dá para salvar a senha (oferta automática ou cadastro manual para `mmastria.github.io`);
2. tocar no campo oferece a senha, com Face ID ou digital;
3. funciona com o usuário escondido.

Se o item 3 falhar, voltamos a conversar antes de mostrar o usuário.

## Como saber que ficou pronto
- Um café salvo num aparelho aparece em outro, sem token.
- Sem token válido do dono, não se chega à lista de edição.
- Depois de recarregar, o token é pedido de novo e não está em nenhum armazenamento do navegador.
- Sem internet, os cafés já vistos continuam disponíveis para preparar.
- Os cafés que existiam no aparelho do dono estão na lista publicada ou intactos no aparelho.

## Fica a cargo de quem constrói
Organização do código, textos de mensagens, testes. O teste de build que proíbe endereços `http` precisa liberar a API do GitHub. O README passa a explicar a criação do token e que é preciso `git pull` antes de enviar mudanças do Mac.
