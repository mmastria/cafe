# Meus Cafés

App de receitas de café coado: cadastro salvo no celular e preparo com cronômetro, bipes e pulsos.
Um único HTML, sem bibliotecas, publicado como artifact no claude.ai.

## Testar e gerar

```bash
node --test
```

```bash
node tools/build.js
```

O resultado fica em `dist/cafe.html`.

## Publicar

App: https://claude.ai/artifact/3t2fbUakr5E6Rf5rzgntmL (privado). Teste de som e tela: https://claude.ai/artifact/NE52MMuUB2ZsX6W14E9Buw

Numa sessão do Claude: "publique dist/cafe.html" no artifact do app. Publicar no mesmo endereço mantém os cafés salvos.

## Limites conhecidos

- Os cafés ficam só no navegador de cada aparelho, sem cópia de segurança.
- O som só toca com o celular fora do modo silencioso.
- Bipes e tela acesa valem com o app aberto na frente.

## Onde fica cada coisa

- `src/`: `core.js` (cálculo e validação), `storage.js`, `brew.js` (preparo), `device.js` (áudio e tela), `app.js` (telas)
- `tests/`: testes das regras
- `docs/superpowers/`: design e plano
- `spike/`: teste de som e tela feito antes da construção
