# Sinal da balança: documento de design

Data: 2026-11-30. Situação: aprovado; em 2026-11-30 o sinal passou a ser salvo junto dos cafés.
Itens com **(proposta)** não foram pedidos; passaram a valer com a aprovação.

## Objetivo

Iniciar o cronômetro sem tocar na tela: o app ouve o bipe que a balança emite ao ser acionada e dispara **Iniciar**. Para isso, aprende antes o som da balança do usuário.

## Não são objetivos

- Reconhecer balanças sem gravação prévia.
- Parar ou zerar o cronômetro por som.
- Guardar ou enviar áudio. Só são salvos o tom, a duração e a data da gravação.

## Caminhos considerados

| Caminho | Troca |
|---|---|
| **O app aprende o bipe (escolhido)** | serve para qualquer balança; exige uma gravação em Configurações |
| Ajustar o detector a um arquivo gravado | sem tela extra; trocar de balança exige mudar o código |
| Detector genérico de bipe curto | mais simples; dispara com micro-ondas e outros bipes |

## Configurações

Antes da lista "Cafés cadastrados": botão **Gravar sinal da balança**, com a largura e o formato de "+ Novo café". Logo abaixo, uma caixa de mensagens do mesmo tamanho (só texto, sem toque). A caixa cresce se o texto não couber **(proposta)**.

| Momento | Texto da caixa |
|---|---|
| Sem sinal gravado | Gravar sinal da balança |
| Gravando | Pressione várias vezes o botão da balança que emite o som. 5 (conta até 1) |
| Reconheceu | Sinal identificado e salvo. (por 3 s) **(proposta)** |
| Com sinal gravado | Regravar sinal da balança |
| Não reconheceu | Sinal não identificado. Tente de novo. **(proposta)** |
| Sem microfone ou permissão | Não foi possível usar o microfone. **(proposta)** |
| Salvando no GitHub | Salvando… **(proposta)** |
| Falha ao salvar | Não foi possível salvar. {motivo} (as mesmas frases dos cafés) **(proposta)** |

- A contagem de 5 s começa depois que o microfone abre, não no pedido de permissão.
- Durante a gravação o botão fica desabilitado. Sair da tela cancela e desliga o microfone.
- Regravar substitui o sinal anterior **só se a nova gravação for válida**; se falhar, o anterior continua **(proposta)**.
- Gravação válida: ao menos **3** bipes com tom e duração parecidos **(proposta)**.
- O rótulo do botão não muda; quem muda é a caixa.

**Quem vê:** Configurações continua exigindo o token. Só o dono grava; o sinal salvo vale para todos os aparelhos.

## Onde o sinal é salvo

Na mesma pasta dos cafés: `sinal.json`, na raiz do repositório, ao lado de `cafes.json`.

- Formato: `{ "version": 1, "freq": <Hz>, "duracao": <ms>, "gravadoEm": "<ISO>" }`.
- Gravar cria um commit na `main` com o token, como salvar um café. "Sinal identificado e salvo." só aparece depois do commit.
- O app lê o arquivo quando lê os cafés e guarda uma cópia no aparelho, para abrir sem internet. Vale a gravação mais nova.
- Arquivo ausente ou ilegível: vale a cópia; sem cópia, não há sinal.
- Os outros aparelhos recebem o sinal depois da publicação do Pages (cerca de um minuto).
- O repositório é público: tom, duração e data ficam visíveis.

## Preparo

- O botão do microfone só fica habilitado com sinal gravado válido **e** com o cronômetro em **Iniciar** **(a segunda condição é proposta)**.
- Pressionado: abre o microfone e escuta o sinal gravado.
- Reconheceu: dispara Iniciar, solta o botão e desliga o microfone.
- Também solta o botão e desliga o microfone: tocar de novo no microfone, tocar em Iniciar, sair da tela ou o app deixar de ficar visível **(proposta)**.
- Se o microfone for negado, o botão volta a solto, sem mensagem **(proposta)**.

## Como funciona

- `src/signal.js` (novo): funções puras. Recebem trechos de áudio e devolvem os bipes (tom dominante e duração), o sinal aprendido e se um bipe combina com ele. Testadas com sons sintéticos.
- `src/device.js`: abre e fecha o microfone, sem cancelamento de eco, redução de ruído nem ganho automático, que podem apagar um bipe.
- `src/github.js`: grava `sinal.json`, criando o arquivo na primeira vez.
- `src/app.js`: as duas telas.
- `tools/build.js`: inclui `signal.js` e copia `sinal.json`, se existir, para o Pages.
- Faixas e tolerâncias do detector: escolha de quem constrói, ajustada no teste com a balança.

## Riscos

- **Bipes do app no iPhone:** o Iniciar disparado por som não é um toque, e o iOS só libera áudio a partir de um toque. O toque no microfone precisa liberar o áudio dos bipes; sem isso o preparo fica mudo.
- **Volume e saída:** abrir o microfone no iPhone pode mudar a saída ou o volume dos bipes depois.
- **Ruído parecido:** um som com o mesmo tom e duração dispara o cronômetro.
- Um sinal gravado em um aparelho pode não ser reconhecido por outro, com microfone diferente.
- O microfone exige HTTPS; funciona no site publicado.

## Verificação

- Testes automáticos do detector e da gravação do sinal.
- No navegador: estados da caixa e do botão, com som simulado.
- **Só no aparelho (usuário):** reconhecer a balança real, e os bipes do app depois de um Iniciar por som.
