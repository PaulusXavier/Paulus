---
id: programacao-firebase-regras
nome: Programação: Firebase e regras de segurança
quando: regras do firestore; firebase segurança; permission denied firebase; missing or insufficient permissions; login firebase
---
- A configuração web do Firebase não é senha; quem protege são o Authentication e as Security Rules.
- Regra por dono: `match /usuarios/{uid}/{doc=**} { allow read, write: if request.auth != null && request.auth.uid == uid; }`
- Nunca publique `allow read, write: if true`.
- `permission-denied`: confira se há login, se o caminho bate com a regra e se as regras foram publicadas.
- Regra não filtra: a consulta precisa pedir só o que a regra permite.
- Teste no simulador de regras antes de publicar.
