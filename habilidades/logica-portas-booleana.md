---
id: logica-portas-booleana
nome: Portas lógicas e álgebra booleana: AND, OR, NOT, NAND, NOR, XOR
quando: portas lógicas; álgebra booleana; saída da porta; tabela-verdade de circuito; nand universal; meio somador; somador completo; circuito digital; and or not xor
texto: sim
---

## Como abordar

Cada porta recebe bits (0 ou 1) e devolve um bit. Escreva a expressão com parênteses, monte a tabela com todas as 2ⁿ combinações de entrada e calcule de dentro para fora.

## Tabelas básicas

- AND: 1 só se **todas** as entradas são 1. OR: 1 se **alguma** é 1. NOT: inverte.
- NAND = NOT(AND); NOR = NOT(OR). XOR: 1 se as entradas **diferem**; XNOR: 1 se são iguais.
- Precedência usual: NOT, depois AND/NAND, depois XOR/XNOR, depois OR/NOR. Em caso de dúvida, mostre os parênteses que adotou.

## Resultados úteis

- **NAND e NOR são universais:** NOT A = A NAND A; A AND B = (A NAND B) NAND (A NAND B); A OR B = (A NAND A) NAND (B NAND B). Vale o dual para NOR.
- De Morgan: NOT(A AND B) = NOT A OR NOT B; NOT(A OR B) = NOT A AND NOT B.
- **Meio somador:** soma = A XOR B; vai-um = A AND B. **Somador completo:** soma = A XOR B XOR Cin; Cout = (A AND B) OR (Cin AND (A XOR B)).
- Duas expressões são equivalentes se têm a mesma coluna de saída na tabela.

O aparelho avalia expressões e monta a tabela (`shared/logica-estrategia.mjs`) quando os operadores vêm em MAIÚSCULAS (AND, OR, NOT...).
