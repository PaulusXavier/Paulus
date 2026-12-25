---
id: programacao-seguranca-web-xss
nome: Programação: segurança em app web
quando: xss; escapar html; segurança no javascript; chave de api no front; validar entrada do usuário
---
- XSS: texto de fora vira código ao entrar em `innerHTML`. Use `textContent` ou `createElement`; evite `eval`.
- Tudo que está no navegador é visível: segredo e chave de IA ficam no servidor (Worker).
- Validar na tela ajuda o usuário; quem protege é a checagem no servidor e nas regras do banco.
- Política CSP limita de onde vêm scripts.
- Dado pessoal não vai em URL, log nem repositório.
- CSV exportado: célula começando com `=`, `+`, `-` ou `@` pode virar fórmula no Excel; prefixe com apóstrofo.
