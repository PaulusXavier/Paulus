# Vídeos (v0.60.1)

Botão `#vd` no cabeçalho (grupo "Meu dia a dia"; no celular fica no menu). Digite "vídeos" no console para abrir. Código: `console/videos.js`.

- **Formatos:** o que o navegador do aparelho decodifica (MP4, WebM, MOV, 3GP e muitos MKV). Se o contêiner falha, o módulo tenta de novo com outros tipos MIME; se ainda falhar, avisa e sugere converter para MP4 (H.264/AAC) ou usar VLC/MX Player. AVI, WMV, FLV e áudio DTS/AC3 geralmente não tocam em navegador.
- **Gestos (toque):** toque duplo nas laterais ±10 s, no centro play/pausa; deslizar na horizontal muda a posição, na vertical muda brilho (esquerda) ou volume (direita).
- **Recursos:** lista de reprodução, velocidade 0,5× a 3×, ajuste da imagem, legendas .srt/.vtt/.ass, faixa de áudio, picture-in-picture, tela cheia com giro para paisagem, tela sempre ligada, controles na tela de bloqueio e continuar de onde parou.
- **Privacidade:** os arquivos são lidos por `blob:` no próprio aparelho. Só a posição de cada vídeo (nome e tamanho) e o tamanho da legenda ficam no `localStorage` (`paulus_video_v1`). Nada passa pelo Worker, pela IA nem pela rede.
- **CSP:** já cobre com `media-src 'self' blob:`.

**Celular e tablet (Android):** o botão Voltar fecha o painel (ou o menu lateral) em vez de sair do app; pressionar e segurar na tela toca a 2× enquanto durar o toque; botões, barras e itens maiores em telas de toque; o painel ocupa a tela toda no tablet; picture-in-picture automático ao sair do app (Chrome recente).

**Celular e tablet (v2):** **bloqueio de toque** (cadeado à esquerda; toque na tela mostra o cadeado para liberar); **girar a tela** (botão à direita; vídeo em pé trava em retrato, deitado em paisagem); **pinça** para preencher/ajustar; **toques duplos em série** (+10, +20, +30 s) com retorno visual; ignora deslizes na borda da tela (gesto de voltar do Android); barras de volume e brilho; rodinha de carregando; **tela cheia também no iPhone**; paisagem imersiva no celular; **sincronia da legenda** (±0,5 s); **soneca** (15/30/60 min ou fim do vídeo); título sem extensão; quadro do vídeo como capa na tela de bloqueio; fechar o painel não interrompe o picture-in-picture; atalhos J/L, < >, 0–9, C, P.
