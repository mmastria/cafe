# Meus Cafés

App de receitas de café coado: lista de cafés igual para todos, editada só pelo dono, e preparo com cronômetro, bipes e pulsos.
Um único HTML, sem bibliotecas, publicado no GitHub Pages: https://mmastria.github.io/cafe/

## Testar e gerar

```bash
node --test
```

```bash
node tools/build.js
```

O resultado fica em `dist/cafe.html` (a página única) e em `dist/pages/` (`index.html`, `cafes.json` e `sw.js`, o que vai para o Pages).

## Publicar

As Configurações mostram a versão (número de commits na `main`) e a data e hora da publicação, no horário de São Paulo.

GitHub Pages: cada push na `main` roda os testes, gera a página e publica (`.github/workflows/pages.yml`). App: https://mmastria.github.io/cafe/

Salvar ou excluir um café no app também cria um commit na `main` (em `cafes.json`). Por isso, antes de enviar mudanças do Mac:

```bash
git pull --rebase
```

O artifact do claude.ai (https://claude.ai/artifact/3t2fbUakr5E6Rf5rzgntmL, privado) não é mais atualizado: continua como está, com os próprios cafés. Teste de som e tela: https://claude.ai/artifact/NE52MMuUB2ZsX6W14E9Buw.

## Cafés e edição

Os cafés publicados estão em `cafes.json`. Quem abre o app consulta e prepara sem token; só o dono cadastra, altera e exclui, entrando pela engrenagem com um token do GitHub.

Ao editar `cafes.json` à mão (ou reverter um commit dele), atualize também `updatedAt` para a data e hora atuais, em ISO (`date -u +%Y-%m-%dT%H:%M:%S.000Z`), sempre depois do valor que estava publicado. Sem isso, os aparelhos que já têm uma cópia continuam com a lista anterior.

O token fica só na memória: recarregar o app ou tocar em "Sair" o descarta.

Se o aparelho tiver cafés da versão anterior que não estão na lista publicada, as Configurações oferecem "Publicar" ou "Ignorar", uma única vez. Até ser publicado, um café desses não aparece no Início; os dados antigos não são apagados.

No iPhone, é provável (não testado) que o Safari e o ícone na Tela de Início guardem os dados em separado. Por isso, entre nas Configurações naquele em que os cafés foram salvos.

### Sinal da balança

Em Configurações, "Gravar sinal da balança" abre o microfone por 5 segundos: pressione várias vezes o botão da balança que apita. O app guarda só o tom e a duração do bipe em `sinal.json` (um commit na `main`, como os cafés); nenhum áudio é salvo. O sinal vale para todos os aparelhos, e só quem tem token grava.

No preparo, o botão do microfone escuta esse bipe e dispara o Iniciar. Tocar de novo, tocar em Iniciar ou sair da tela desliga o microfone.

### Criar o token

1. No GitHub: Settings > Developer settings > Personal access tokens > Fine-grained tokens > Generate new token.
2. Defina uma validade (Expiration).
3. Repository access: Only select repositories, apenas `mmastria/cafe`.
4. Permissions > Repository permissions > Contents: Read and write.
5. Gere o token e salve no gerenciador de senhas do aparelho, para o site `mmastria.github.io`, com o usuário `mmastria` e o token como senha.

Essa permissão alcança todos os arquivos do repositório, não só `cafes.json`. Não escreva o token em arquivos nem em mensagens. Quando vencer, crie outro e atualize a senha salva.

## Limites conhecidos

- Sinal da balança: ainda não testado em aparelhos. Outro microfone pode não reconhecer um sinal gravado em um aparelho diferente, um som parecido dispara o preparo, e os outros aparelhos recebem uma gravação nova só depois da publicação.
- Depois de salvar, os outros aparelhos não veem a mudança na hora: a publicação do Pages leva cerca de um minuto (estimativa; pode levar alguns minutos). A lista é relida quando o app é aberto ou recarregado e quando volta a ficar visível (por exemplo, ao retornar de outro app), não enquanto fica parado na tela. Fora do Início, a lista nova aparece ao voltar para ele.
- Não há edição sem internet.
- Sem internet, o app abre com a última lista vista, desde que já tenha sido aberto uma vez com internet (`src/sw.js`). O navegador pode apagar essa cópia; no iPhone, o risco é menor pela Tela de Início. Ainda não testado em aparelhos.
- O preenchimento do token pelo gerenciador de senhas foi testado no iPhone em uma página de teste separada; o formulário de entrada do app ainda não foi testado em aparelhos. No Android não foi testado.
- O som só toca com o celular fora do modo silencioso.
- Bipes e tela acesa valem com o app aberto na frente.

## Onde fica cada coisa

- `cafes.json`: lista publicada
- `sinal.json`: sinal da balança (existe depois da primeira gravação)
- `src/`: `core.js` (cálculo e validação), `storage.js` (formato e cafés antigos do aparelho), `shared.js` (lista publicada e cópia local), `github.js` (login, leitura e gravação), `brew.js` (preparo), `signal.js` (sinal da balança), `device.js` (áudio, microfone e tela), `app.js` (telas), `sw.js` (abrir sem internet)
- `tests/`: testes das regras e do build
- `docs/superpowers/`: design e plano
- `spike/`: teste de som e tela feito antes da construção
