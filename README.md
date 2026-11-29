# Meus Cafés

App de receitas de café coado: cadastro salvo no celular e preparo com cronômetro, bipes e pulsos.
Um único HTML, sem bibliotecas, publicado no GitHub Pages: https://mmastria.github.io/cafe/

## Testar e gerar

```bash
node --test
```

```bash
node tools/build.js
```

O resultado fica em `dist/cafe.html` (artifact) e `dist/pages/index.html` (Pages).

## Publicar

GitHub Pages: cada push na `main` roda os testes, gera a página e publica (`.github/workflows/pages.yml`). App: https://mmastria.github.io/cafe/

Artifact (privado): https://claude.ai/artifact/3t2fbUakr5E6Rf5rzgntmL. Teste de som e tela: https://claude.ai/artifact/NE52MMuUB2ZsX6W14E9Buw. Para atualizar, numa sessão do Claude: "publique dist/cafe.html" no artifact do app.

Cada endereço guarda os próprios cafés: o que foi cadastrado em um não aparece no outro.

## Limites conhecidos

- Os cafés ficam só no navegador de cada aparelho, sem cópia de segurança.
- O som só toca com o celular fora do modo silencioso.
- Bipes e tela acesa valem com o app aberto na frente.

## Onde fica cada coisa

- `src/`: `core.js` (cálculo e validação), `storage.js`, `brew.js` (preparo), `device.js` (áudio e tela), `app.js` (telas)
- `tests/`: testes das regras
- `docs/superpowers/`: design e plano
- `spike/`: teste de som e tela feito antes da construção
