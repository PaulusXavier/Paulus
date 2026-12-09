---
id: programacao-git-basico
nome: Programação: git no dia a dia
quando: git commit; git push; desfazer no git; conflito no git; branch no git; github passo a passo
---
- Fluxo básico: `git status` (o que mudou), `git add arquivo`, `git commit -m "o que mudou e por quê"`, `git push`. Commit pequeno, um assunto por vez.
- Ver o que mudou: `git diff` (não commitado) e `git log --oneline` (histórico).
- Desfazer sem perder trabalho: arquivo ainda não commitado, `git restore arquivo`; último commit com erro de mensagem, `git commit --amend`; commit já enviado, `git revert (número do commit)` (cria um commit que desfaz).
- Evite `git reset --hard` e `git push --force`: apagam trabalho; só use sabendo exatamente o que vai sumir.
- Branch para experimentar: `git switch -c minha-ideia`; voltar: `git switch main`; juntar: `git merge minha-ideia`.
- Conflito: o git marca `<<<<<<<`, `=======` e `>>>>>>>` no arquivo; escolha o que fica, apague as marcas, `git add` e `git commit`.
- Nunca commite senha, chave de API ou dado de pessoa; se isso aconteceu, trate o segredo como vazado e troque-o.
