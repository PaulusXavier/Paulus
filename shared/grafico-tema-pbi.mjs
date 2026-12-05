// Tema "Power BI" para todos os gráficos desenhados no aparelho: cartão branco com borda fina, título à esquerda em Segoe UI,
// grade clara sem eixo vertical pesado, barras de canto reto, rótulos cinza e destaque ao passar o mouse.
// A paleta (azul #118DFF, azul-marinho #12239E, laranja #E66C37, roxo #6B007B, rosa #E044A7...) vem das próprias constantes dos desenhos
// (PBI_PALETA abaixo é a fonte única); aqui só se muda a casca, de forma idempotente e sem mexer em dados nem em textos.
//   temaPowerBISvg(svg) -> o mesmo SVG com o tema (devolve o original se algo não bater)
//   temaPowerBI(resp)   -> a resposta do gráfico com o svg tematizado
export const PBI_PALETA = ['#118DFF', '#12239E', '#E66C37', '#6B007B', '#E044A7', '#744EC2', '#D9B300', '#D64550'];

const CSS = 'text{font-family:"Segoe UI","Segoe UI Web (West European)",-apple-system,BlinkMacSystemFont,Roboto,"Helvetica Neue",Arial,sans-serif}' +
  '.title{font-size:16px;font-weight:600;fill:#252423}.label{fill:#605E5C}.small{fill:#605E5C}.val{fill:#252423}' +
  '.grid{stroke:#EAEAEA;stroke-width:1}.axis{stroke:#C8C6C4;stroke-width:1}' +
  'rect[fill]:not([fill="#ffffff"]):not([fill="none"]):hover,path[fill]:not([fill="none"]):hover,circle:hover{opacity:.82}';

function tagTexto(tag, f) { return tag.replace(/<text\b[^>]*>/g, f); }

export function temaPowerBISvg(svg) {
  if (typeof svg !== 'string' || !/^<svg\b/.test(svg) || svg.indexOf('data-tema="pbi"') >= 0) return svg;
  try {
    const vb = /viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/.exec(svg);
    if (!vb) return svg;
    const W = Number(vb[1]), H = Number(vb[2]);
    let s = svg.replace(/^<svg\b/, '<svg data-tema="pbi"');
    // canto reto nas barras e colunas (não nos quadradinhos da legenda)
    s = s.replace(/<rect\b[^>]*>/g, (t) => {
      const w = /\swidth="([\d.]+)"/.exec(t), h = /\sheight="([\d.]+)"/.exec(t);
      return w && h && Number(w[1]) > 16 && Number(h[1]) > 16 && / rx="[\d.]+"/.test(t) ? t.replace(/ rx="[\d.]+"/, '') : t;
    });
    // título, subtítulo e rodapé alinhados à esquerda, como no Power BI
    let achouTitulo = false;
    s = tagTexto(s, (t) => {
      if (/class="title"/.test(t) && !achouTitulo) { achouTitulo = true; return t.replace(/\sx="[\d.]+"/, ' x="24"').replace(/\stext-anchor="middle"/, ' text-anchor="start"'); }
      if (/class="small"/.test(t) && /\sx="480"/.test(t) && /text-anchor="middle"/.test(t)) {
        const y = /\sy="([\d.]+)"/.exec(t);
        if (y && Number(y[1]) > 40 && Number(y[1]) < 70) return t.replace(/\sx="480"/, ' x="24"').replace(/\stext-anchor="middle"/, ' text-anchor="start"');
        if (y && Number(y[1]) > H - 40) return t.replace(/\sx="480"/, ' x="24"').replace(/\stext-anchor="middle"/, ' text-anchor="start" style="fill:#A19F9D;font-size:10px"');
      }
      return t;
    });
    // cartão: fundo branco com borda fina e cantos suaves + estilo (depois do </desc>, ou logo após a abertura)
    const cartao = '<rect x=".5" y=".5" width="' + (W - 1) + '" height="' + (H - 1) + '" rx="6" fill="none" stroke="#E1DFDD"/><style>' + CSS + '</style>';
    if (/<\/desc>/.test(s)) s = s.replace('</desc>', '</desc>' + '<rect width="100%" height="100%" fill="#ffffff"/>' + cartao);
    else s = s.replace(/^(<svg\b[^>]*>)/, '$1<rect width="100%" height="100%" fill="#ffffff"/>' + cartao);
    return s;
  } catch (e) { return svg; }
}

export function temaPowerBI(resp) {
  if (!resp || typeof resp.svg !== 'string' || !resp.svg) return resp;
  const novo = temaPowerBISvg(resp.svg);
  return novo === resp.svg ? resp : Object.assign({}, resp, { svg: novo });
}
