---
id: logica-provas-metodo
nome: Como construir e conferir uma demonstração lógica
quando: demonstre; provar logicamente; prova direta; prova por contradição; contraposição; prova condicional; contraexemplo; consequência lógica; derivação formal
texto: sim
---

- Primeiro declare o que será provado, as premissas, definições, domínio e regras permitidas. Separe hipótese de fato observado e de conclusão.
- Prova direta encadeia premissas e regras justificadas; condicional supõe A para derivar B e então concluir A→B; por casos requer cobrir todas as possibilidades; redução ao absurdo supõe a negação e deriva contradição conforme as regras do sistema. Contraposição de A→B é ¬B→¬A na lógica clássica, não B→A.
- Prova por contramodelo: para refutar validade, forneça uma interpretação em que todas as premissas sejam verdadeiras e a conclusão falsa. Um só contraexemplo basta.
- Indução matemática exige base e passo P(n)→P(n+1), no domínio declarado; indução forte supõe os casos anteriores necessários. Exaustão prova algo só se o universo for finito e todos os casos forem cobertos; muitos exemplos não provam uma regra geral.
- Separar semântica e sintaxe: Γ ⊨ C significa que em toda interpretação que torna as premissas Γ verdadeiras, C também é verdadeira; Γ ⊢ C significa que há derivação de C pelas regras do sistema escolhido. Não afirmar equivalência entre ⊨ e ⊢ sem metateorema aplicável.
- Validade preserva verdade; solidez requer validade e premissas verdadeiras. Se os dados não determinam a conclusão, mostre dois modelos compatíveis que diferem nela. Não confunda plausibilidade, testes ou exemplos com prova.
- Cada linha deve ter justificativa e escopo correto; confira cobertura de casos, base/passo e contraexemplos. Paulus só confere fragmentos formalizados no código; português ambíguo pode produzir formalização errada.
