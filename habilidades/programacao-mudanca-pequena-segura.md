---
id: programacao-mudanca-pequena-segura
nome: Programação: mudança pequena, segura e reversível
quando: mudança pequena; menor mudança possível; como desfazer uma mudança; reverter mudança no código; publicar com segurança; flag de funcionalidade; atualização quebrou o app
---
- Um objetivo por mudança. Correção, reorganização e funcionalidade nova vão em mudanças separadas: assim o teste diz o que quebrou.
- Poucos arquivos, sem renomear o que não precisa. Se a mudança não cabe em duas frases, divida.
- Antes de mexer, confirme que a suíte passa. Se já falha antes, conserte ou anote primeiro; senão não dá para saber o que você quebrou.
- Sempre tenha volta: `git revert` seguido do código do commit desfaz uma mudança sem apagar o histórico; guarde o zip da versão anterior.
- Funcionalidade nova arriscada: ponha atrás de um interruptor (uma constante ou configuração que liga e desliga) e publique desligada; ligue depois de conferir.
- Mudança que mexe em dado guardado (localStorage, Firebase) precisa continuar lendo o formato antigo, ou quem já usa perde dados.
- Service worker: o nome do cache leva a versão; mudou arquivo, suba a versão, senão o aparelho fica preso na antiga.
- Depois de publicar, abra o app de verdade. Se algo estiver errado: volte primeiro, investigue depois.
- Entrega para o Paulo: só os arquivos novos ou alterados, mais a lista do que mudou e como conferir.
