/* Gleba · ícones vetoriais (24x24). Branco = desenho; "#BG" é trocado pela cor de fundo (furos, janelas). */
var GLYPH = {
  /* ---------- marcadores ---------- */
  camera: '<rect x="2.5" y="7" width="19" height="12.5" rx="2.5"/><path d="M8 7l1.6-2.5h4.8L16 7z"/><circle cx="12" cy="13.2" r="4.1" fill="#BG"/><circle cx="12" cy="13.2" r="2.3"/><circle cx="18.3" cy="9.6" r="1"  fill="#BG"/>',
  interruptor: '<path d="M12 2.5a6.6 6.6 0 0 0-4 11.9c.8.6 1.2 1.4 1.2 2.3v.8h5.6v-.8c0-.9.4-1.7 1.2-2.3A6.6 6.6 0 0 0 12 2.5z"/><rect x="9.2" y="18.4" width="5.6" height="1.6" rx=".8"/><rect x="10" y="20.6" width="4" height="1.6" rx=".8"/><path d="M12.6 6l-2.8 4.4h2.2l-.8 3.6 3-4.6h-2.2z" fill="#BG"/>',
  bebedouro: '<path d="M12 2.6s-6.6 7.6-6.6 12.2a6.6 6.6 0 0 0 13.2 0C18.6 10.2 12 2.6 12 2.6z"/><path d="M8.6 14.6a3.4 3.4 0 0 0 3.4 3.4" fill="none" stroke="#BG" stroke-width="1.7" stroke-linecap="round"/>',
  aspersor: '<rect x="10.6" y="13" width="2.8" height="8.5" rx=".8"/><rect x="7.5" y="20" width="9" height="2" rx="1"/><circle cx="12" cy="12" r="2.4"/><g fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round"><path d="M7 9.4a7 7 0 0 1 10 0"/><path d="M4 6.3a11.2 11.2 0 0 1 16 0"/></g>',
  bomba: '<circle cx="12" cy="10.5" r="7.5" fill="none" stroke="#fff" stroke-width="2.2"/><path d="M12 3v15M4.5 10.5h15" stroke="#fff" stroke-width="2"/><circle cx="12" cy="10.5" r="2.6"/><rect x="10.3" y="17" width="3.4" height="5" rx="1"/>',
  porteira: '<rect x="2.5" y="4" width="2.6" height="17" rx=".8"/><rect x="18.9" y="4" width="2.6" height="17" rx=".8"/><g stroke="#fff" stroke-width="1.9" stroke-linecap="round"><path d="M5.5 7h13M5.5 12h13M5.5 17h13M6 16.6L18 7.4"/></g>',
  cocho: '<path d="M2.5 8.5h19l-2.6 8.5H5.1z"/><path d="M5 10.6h14" stroke="#BG" stroke-width="1.4"/><rect x="5.6" y="16.4" width="2.3" height="4.6" rx=".6"/><rect x="16.1" y="16.4" width="2.3" height="4.6" rx=".6"/>',
  saleiro: '<path d="M2.5 9L12 3.2 21.5 9z"/><rect x="5" y="8.6" width="2" height="9"/><rect x="17" y="8.6" width="2" height="9"/><path d="M4 13h16l-1.6 5H5.6z"/><rect x="3.5" y="19.3" width="17" height="1.8" rx=".9"/>',
  poco: '<path d="M3.5 9.2L12 4l8.5 5.2z"/><rect x="5.8" y="8.8" width="1.9" height="6"/><rect x="16.3" y="8.8" width="1.9" height="6"/><path d="M7.7 11h8.6" stroke="#fff" stroke-width="1.4"/><path d="M12 11v3.2" stroke="#fff" stroke-width="1.2"/><rect x="11" y="13.6" width="2" height="1.8" rx=".3"/><rect x="4" y="14.6" width="16" height="6.8" rx="1.2"/><path d="M4 17.6h16" stroke="#BG" stroke-width="1"/>',
  caixa: '<rect x="5" y="3" width="14" height="9.5" rx="2.2"/><path d="M5 6.4h14" stroke="#BG" stroke-width="1.1"/><g stroke="#fff" stroke-width="1.8" stroke-linecap="round"><path d="M7.3 12.5L6 21.5M16.7 12.5l1.3 9M7 17h10M7.3 13.5l9.4 7M16.7 13.5l-9.4 7"/></g>',
  energia: '<path d="M13.6 1.8L4.6 13.4h6.2l-1.8 8.8 10-12.2h-6.4z"/>',
  solar: '<path d="M4.4 4.5h15.2l2.4 10H2z"/><g stroke="#BG" stroke-width="1.2"><path d="M3.3 9.5h17.4M9.4 4.5l-.8 10M14.6 4.5l.8 10"/></g><rect x="11" y="14.5" width="2" height="5"/><rect x="7.5" y="19.5" width="9" height="2" rx="1"/>',
  combustivel: '<rect x="3.5" y="3" width="10.5" height="18.5" rx="1.8"/><rect x="5.6" y="5.3" width="6.3" height="5" rx=".8" fill="#BG"/><rect x="2.5" y="20" width="12.5" height="2" rx="1"/><path d="M14 9h2.2a1.8 1.8 0 0 1 1.8 1.8v5.6a1.5 1.5 0 0 0 3 0V8.2L18.8 5.6" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  antena: '<g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M5.3 8.3a9.4 9.4 0 0 1 13.4 0"/><path d="M8 11.2a5.6 5.6 0 0 1 8 0"/></g><circle cx="12" cy="14.2" r="1.9"/><path d="M12 15.5l-4.5 7h9z"/>',
  arvore: '<circle cx="12" cy="8.6" r="6.3"/><circle cx="7.4" cy="12" r="3.6"/><circle cx="16.6" cy="12" r="3.6"/><rect x="10.8" y="12.5" width="2.4" height="9" rx=".6"/><rect x="7.5" y="20.4" width="9" height="1.6" rx=".8"/>',
  ponte: '<rect x="1.5" y="8" width="21" height="2.6" rx=".6"/><path d="M2.5 10.6h19V13c-2.7 0-5-1.4-9.5-1.4S5.2 13 2.5 13z"/><path d="M4 13.4v6.6M20 13.4v6.6" stroke="#fff" stroke-width="2"/><g stroke="#fff" stroke-width="1.3"><path d="M4 8V5M8 8V5M12 8V5M16 8V5M20 8V5M3 5h18"/></g>',
  atencao: '<path d="M12 2.6L22.4 20.6H1.6z" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/><rect x="10.8" y="8.6" width="2.4" height="6.6" rx="1.2" fill="#BG"/><circle cx="12" cy="17.7" r="1.35" fill="#BG"/>',
  outro: '<circle cx="12" cy="12" r="7.2" fill="none" stroke="#fff" stroke-width="2.2"/><circle cx="12" cy="12" r="3.2"/>',

  /* ---------- ícone de "eu" (vista lateral, virado para a direita) ---------- */
  seta: '<path d="M12 2.2l7.8 19.2-7.8-4.6-7.8 4.6z"/>',
  pessoa: '<circle cx="12" cy="4.4" r="2.6"/><path d="M9.6 8.2h4.8a2 2 0 0 1 2 2v5.8h-2V22h-2.1v-5.6h-.6V22h-2.1v-6H7.6v-5.8a2 2 0 0 1 2-2z"/>',
  cavalo: '<path d="M4.6 9.1C5.2 8.4 6.1 8 7.3 8h6.2c1 0 1.7-.5 2.1-1.3l1.5-3c.3-.6 1-.9 1.6-.7l3 2.5c.5.5.3 1.3-.4 1.4l-1.9.3-2 2.7v3.7c0 .8-.4 1.4-1 1.6V21h-1.5v-5.6H8.5V21H7v-5.8c-1.3-.4-2.2-1.4-2.2-2.7z"/><path d="M4.9 9.6C3.2 10.2 2.5 12.2 2.6 15.6" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/><path d="M17.9 3.4l.4-1.9 1.1 2.3z"/><path d="M15.8 6.4c.6-1 1-1.8 1.4-2.6" fill="none" stroke="#BG" stroke-width=".8"/>',
  trator: '<path d="M3.2 3h7.6l.6 7.4H3.2z"/><path d="M4.6 4.4h4.7l.4 4.6H4.6z" fill="#BG"/><path d="M10.4 9.2h8.4c1.1 0 2 .9 2 2V15H11z"/><rect x="15.6" y="5" width="1.4" height="4.4" rx=".5"/><rect x="8.6" y="12.6" width="12.2" height="3" rx=".6"/><circle cx="6.8" cy="16" r="5.4"/><circle cx="6.8" cy="16" r="2.3" fill="#BG"/><circle cx="6.8" cy="16" r="1"/><circle cx="18.6" cy="18.6" r="3.2"/><circle cx="18.6" cy="18.6" r="1.3" fill="#BG"/>',
  trator_impl: '<g transform="translate(5 1.6) scale(.79)"><path d="M3.2 3h7.6l.6 7.4H3.2z"/><path d="M4.6 4.4h4.7l.4 4.6H4.6z" fill="#BG"/><path d="M10.4 9.2h8.4c1.1 0 2 .9 2 2V15H11z"/><rect x="15.6" y="5" width="1.4" height="4.4" rx=".5"/><rect x="8.6" y="12.6" width="12.2" height="3" rx=".6"/><circle cx="6.8" cy="16" r="5.4"/><circle cx="6.8" cy="16" r="2.3" fill="#BG"/><circle cx="6.8" cy="16" r="1"/><circle cx="18.6" cy="18.6" r="3.2"/><circle cx="18.6" cy="18.6" r="1.3" fill="#BG"/></g><path d="M.8 14.6h6.4" stroke="#fff" stroke-width="1.6"/><circle cx="2.2" cy="18.6" r="2.4" fill="none" stroke="#fff" stroke-width="1.5"/><circle cx="5.6" cy="18.6" r="2.4" fill="none" stroke="#fff" stroke-width="1.5"/><path d="M2.2 14.6v1.6M5.6 14.6v1.6" stroke="#fff" stroke-width="1.4"/>',
  colheitadeira: '<rect x="3.6" y="6" width="12.4" height="8.6" rx="1.4"/><path d="M11.4 1.8h5.4l.7 4.6h-6.1z"/><path d="M12.4 2.9h3.5l.4 2.6h-3.9z" fill="#BG"/><path d="M4.2 7.6L.8 4.2" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><path d="M16 9.6h3.4l3.2 5v2.6h-6.6z"/><path d="M17.6 14.8h5" stroke="#BG" stroke-width="1"/><circle cx="13.6" cy="17.4" r="4"/><circle cx="13.6" cy="17.4" r="1.6" fill="#BG"/><circle cx="5.6" cy="19" r="2.6"/><circle cx="5.6" cy="19" r="1" fill="#BG"/>',
  pulverizador: '<path d="M2 3.6v11M1 6h2M1 9.2h2M1 12.4h2" stroke="#fff" stroke-width="1.5"/><rect x="4" y="6.4" width="10.2" height="6" rx="3"/><path d="M14.8 3.6h5.4l.8 6.6h-6.2z"/><path d="M15.9 4.8h3.3l.4 3.7h-3.7z" fill="#BG"/><rect x="3.4" y="12.6" width="18.4" height="1.8" rx=".6"/><circle cx="6.6" cy="18.4" r="3.6"/><circle cx="6.6" cy="18.4" r="1.4" fill="#BG"/><circle cx="18" cy="18.4" r="3.6"/><circle cx="18" cy="18.4" r="1.4" fill="#BG"/>',
  caminhonete: '<path d="M1.5 15.6v-4.5h9.8l2.6-4.3h4.8l3 4.3h.4c.5 0 .9.4.9.9v3.6z"/><path d="M14.5 8h3.6l2.1 3.1h-7.6z" fill="#BG"/><path d="M1.5 11.1h9.8" stroke="#BG" stroke-width=".9"/><circle cx="6" cy="16.2" r="2.9" fill="#BG"/><circle cx="6" cy="16.2" r="2.1"/><circle cx="18" cy="16.2" r="2.9" fill="#BG"/><circle cx="18" cy="16.2" r="2.1"/>',
  carro: '<path d="M1.6 15.6v-3.1c0-.5.3-.9.8-1l3.7-.9 3-3.6h6.8l3.5 3.6 2.2.7c.4.1.8.5.8 1v3.3z"/><path d="M9.6 8.2h2.6v2.4H7.6zM13.3 8.2h2.3l2.3 2.4h-4.6z" fill="#BG"/><circle cx="6.4" cy="16" r="2.9" fill="#BG"/><circle cx="6.4" cy="16" r="2.1"/><circle cx="17.6" cy="16" r="2.9" fill="#BG"/><circle cx="17.6" cy="16" r="2.1"/>',
  caminhao: '<rect x="1.2" y="4" width="13" height="11.6" rx=".8"/><path d="M15 7.4h4.2l2.8 4V15.6h-7z"/><path d="M16.3 8.6h2.5l1.9 2.8h-4.4z" fill="#BG"/><circle cx="5" cy="17.4" r="2.8" fill="#BG"/><circle cx="5" cy="17.4" r="2"/><circle cx="18.4" cy="17.4" r="2.8" fill="#BG"/><circle cx="18.4" cy="17.4" r="2"/>',
  moto: '<g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="16.6" r="3.6"/><circle cx="19" cy="16.6" r="3.6"/><path d="M5 16.6l4.2-5.6h5.2l4.6 5.6M14.4 11l1.6-4.2h2.6"/></g><path d="M7.4 9.4h5.6c.5 0 .8.6.5 1l-.9 1.2H8.6z"/><path d="M10.6 11.4h4.2l-1.4 3.4h-3z"/>',
  quadriciclo: '<path d="M3 11.6c0-1.1.9-2 2-2h11.6c1.6 0 3 1.1 3.4 2.6l.4 1.6H3z"/><rect x="7.6" y="7.2" width="5.6" height="2.4" rx="1.2"/><path d="M16 9.6l1.4-3.6h2.6" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6.2" cy="17.4" r="3.8"/><circle cx="6.2" cy="17.4" r="1.4" fill="#BG"/><circle cx="18" cy="17.4" r="3.8"/><circle cx="18" cy="17.4" r="1.4" fill="#BG"/>',
  bicicleta: '<g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.2" cy="16" r="4"/><circle cx="18.8" cy="16" r="4"/><path d="M5.2 16l4-7.2h7M10.4 16l-1.2-7.2M10.4 16l6.6-7.2 1.8 7.2M15.4 6h2.6M8 6.4h3"/></g>',
  drone: '<g fill="none" stroke="#fff" stroke-width="1.7"><circle cx="5.5" cy="5.5" r="3.4"/><circle cx="18.5" cy="5.5" r="3.4"/><circle cx="5.5" cy="18.5" r="3.4"/><circle cx="18.5" cy="18.5" r="3.4"/></g><path d="M5.5 5.5l13 13M18.5 5.5l-13 13" stroke="#fff" stroke-width="2.2"/><rect x="9" y="9" width="6" height="6" rx="1.6"/>'
};


/* ---------- áreas (piquetes) e estruturas ---------- */
Object.assign(GLYPH, {
  pasto: '<g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M5 20c0-5 .8-8 2.6-11M8.5 20c0-4 1.6-7 4.5-9.4M12 20c0-6-1-10-3.2-14.2M12.5 20c0-5 2.2-9 5.6-12M16.5 20c0-3 1.2-6 3.6-8.2M3 20.6h18"/></g>',
  milho: '<path d="M12 2.6c2.6 0 4.1 3.6 4.1 8.2s-1.5 8.1-4.1 8.1-4.1-3.5-4.1-8.1S9.4 2.6 12 2.6z"/><g stroke="#BG" stroke-width="1.1"><path d="M12 3.6v14.6M9.6 7h4.8M8.9 10.2h6.2M8.9 13.4h6.2M9.6 16.4h4.8"/></g><path d="M8.6 13.6c-2.2 1-3.8 3.7-3.8 7.6 2.2-.3 4.9-1.7 6.6-4.4zM15.4 13.6c2.2 1 3.8 3.7 3.8 7.6-2.2-.3-4.9-1.7-6.6-4.4z"/>',
  soja: '<path d="M4.4 19.6c1-7.6 6.4-12.8 15.2-14-1 7.6-6.4 12.8-15.2 14z"/><circle cx="9.2" cy="15" r="1.7" fill="#BG"/><circle cx="12.3" cy="11.9" r="1.7" fill="#BG"/><circle cx="15.4" cy="8.8" r="1.7" fill="#BG"/><path d="M4.4 19.6L2.6 21.4" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>',
  cana: '<rect x="5" y="5" width="2.6" height="16.5" rx="1"/><rect x="10.7" y="2.5" width="2.6" height="19" rx="1"/><rect x="16.4" y="6" width="2.6" height="15.5" rx="1"/><g stroke="#BG" stroke-width="1.1"><path d="M5 10h2.6M5 15.5h2.6M10.7 7.5h2.6M10.7 13h2.6M10.7 18h2.6M16.4 11h2.6M16.4 16h2.6"/></g><path d="M7.6 9c2-1.5 2.6-3.6 2.4-6M13.3 12c2.4-.6 4-2.4 4.6-5" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>',
  cafe: '<ellipse cx="12" cy="12" rx="6.2" ry="8.8" transform="rotate(32 12 12)"/><path d="M8.6 5.6c3.4 2.8 2.2 9.6 6.8 12.8" fill="none" stroke="#BG" stroke-width="1.7" stroke-linecap="round"/>',
  horta: '<path d="M12 21.2v-8.6" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M12 13.4C12 9 9 6 3.8 6c0 4.4 3 7.4 8.2 7.4zM12 11.2c0-4.4 3-7.6 8.2-7.6 0 4.4-3 7.6-8.2 7.6z"/><path d="M5 21.2h14" stroke="#fff" stroke-width="2" stroke-linecap="round"/>',
  mata: '<circle cx="8" cy="10.5" r="4.6"/><circle cx="15.6" cy="8.6" r="5.4"/><rect x="7" y="13" width="2" height="8" rx=".5"/><rect x="14.6" y="12" width="2" height="9" rx=".5"/><rect x="3.5" y="20.2" width="17" height="1.6" rx=".8"/>',
  corte: '<path d="M3.4 4.6c.2 3 2.2 4.7 4.6 5.1V15c0 3.6 1.9 6.3 4 6.3s4-2.7 4-6.3V9.7c2.4-.4 4.4-2.1 4.6-5.1-1.3 1.4-3.2 2.1-5.3 2.1H8.7c-2.1 0-4-.7-5.3-2.1z"/><circle cx="9.7" cy="11.8" r="1.05" fill="#BG"/><circle cx="14.3" cy="11.8" r="1.05" fill="#BG"/><ellipse cx="12" cy="17.6" rx="2.6" ry="1.9" fill="#BG"/><circle cx="11" cy="17.6" r=".55"/><circle cx="13" cy="17.6" r=".55"/>',
  leite: '<rect x="7" y="2.8" width="10" height="2.6" rx="1"/><path d="M8.2 5.4h7.6v2.2l1.8 2.4v10a1.6 1.6 0 0 1-1.6 1.6H8a1.6 1.6 0 0 1-1.6-1.6V10l1.8-2.4z"/><rect x="6.4" y="12.2" width="11.2" height="3" fill="#BG"/><path d="M12 13.2l-.9 1.2a.9.9 0 1 0 1.8 0z"/>',
  ovelha: '<circle cx="8.6" cy="11.4" r="3.9"/><circle cx="12.6" cy="9.8" r="4.2"/><circle cx="15.6" cy="12.6" r="3.6"/><circle cx="10.6" cy="14.4" r="3.8"/><circle cx="14.4" cy="15" r="3.4"/><ellipse cx="19.4" cy="10" rx="2.6" ry="3.2"/><path d="M17.6 8.2l-1.6-1.4" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/><circle cx="20.1" cy="9.4" r=".7" fill="#BG"/><rect x="9" y="17" width="1.8" height="4.6" rx=".6"/><rect x="14.2" y="17" width="1.8" height="4.6" rx=".6"/>',
  curral: '<rect x="2.6" y="6.5" width="2.6" height="15" rx=".7"/><rect x="10.7" y="6.5" width="2.6" height="15" rx=".7"/><rect x="18.8" y="6.5" width="2.6" height="15" rx=".7"/><rect x="2.6" y="9.4" width="18.8" height="2.4" rx=".6"/><rect x="2.6" y="15" width="18.8" height="2.4" rx=".6"/>',
  casa: '<path d="M12 3.2l9.4 8v10.3h-6.6v-6.2H9.2v6.2H2.6V11.2z"/><rect x="16.2" y="4.2" width="2.4" height="4.2"/>',
  aprisco: '<path d="M2.6 10.4L12 4l9.4 6.4V21.5H2.6z"/><rect x="8.4" y="12.6" width="7.2" height="8.9" fill="#BG"/><path d="M8.4 12.6l7.2 8.9M15.6 12.6l-7.2 8.9" stroke="#fff" stroke-width="1.4"/><rect x="10.6" y="7.4" width="2.8" height="2.6" fill="#BG"/>',
  galpao: '<path d="M2.4 11.6C2.4 7.2 6.7 4 12 4s9.6 3.2 9.6 7.6v9.9H2.4z"/><rect x="7" y="12.6" width="10" height="8.9" fill="#BG"/><g stroke="#fff" stroke-width="1"><path d="M7 15h10M7 17.4h10M7 19.8h10"/></g>',
  silo: '<path d="M6.6 8a5.4 4.6 0 0 1 10.8 0v13.5H6.6z"/><g stroke="#BG" stroke-width="1.1"><path d="M6.6 11h10.8M6.6 15h10.8M6.6 19h10.8"/></g><path d="M12 3.4V2" stroke="#fff" stroke-width="1.6"/>',
  galinheiro: '<path d="M12 2.8c3.6 0 6.4 6.2 6.4 10.6a6.4 6.4 0 0 1-12.8 0C5.6 9 8.4 2.8 12 2.8z"/><path d="M9.4 9.6c.6-1.4 1.4-2.4 2.4-3" fill="none" stroke="#BG" stroke-width="1.3" stroke-linecap="round"/>',
  pocilga: '<circle cx="12" cy="13" r="7.8"/><path d="M5.4 8.6L4 3.6l5 2.2zM18.6 8.6L20 3.6 15 5.8z"/><ellipse cx="12" cy="15.4" rx="3.6" ry="2.6" fill="#BG"/><circle cx="10.7" cy="15.4" r=".8"/><circle cx="13.3" cy="15.4" r=".8"/><circle cx="9" cy="10.6" r="1" fill="#BG"/><circle cx="15" cy="10.6" r="1" fill="#BG"/>',
  maquinas: '<path d="M2 21.5V9.5L12 3.5l10 6v12h-3.4v-8.4H5.4v8.4z"/><rect x="6.8" y="16.6" width="2.6" height="4.9" rx=".4"/><circle cx="14.2" cy="18.6" r="2.9"/><circle cx="14.2" cy="18.6" r="1.1" fill="#BG"/><rect x="6.8" y="14.4" width="8" height="2.6" rx=".5"/>',
  deposito: '<rect x="3" y="11.6" width="8.4" height="8.4" rx="1"/><rect x="12.6" y="11.6" width="8.4" height="8.4" rx="1"/><rect x="7.8" y="3.4" width="8.4" height="8" rx="1"/><g stroke="#BG" stroke-width="1.1"><path d="M3 15.8h8.4M12.6 15.8h8.4M7.8 7.4h8.4"/></g>',
  acude: '<g fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><path d="M2.5 8.5c2.4-2 4.7-2 7 0s4.7 2 7 0 4.7-2 5 0"/><path d="M2.5 13.5c2.4-2 4.7-2 7 0s4.7 2 7 0 4.7-2 5 0"/><path d="M2.5 18.5c2.4-2 4.7-2 7 0s4.7 2 7 0 4.7-2 5 0"/></g>',
  estr: '<rect x="4" y="3" width="16" height="18.5" rx="1.4"/><g fill="#BG"><rect x="7" y="6" width="3.6" height="3"/><rect x="13.4" y="6" width="3.6" height="3"/><rect x="7" y="11" width="3.6" height="3"/><rect x="13.4" y="11" width="3.6" height="3"/><rect x="10.2" y="16" width="3.6" height="5.5"/></g>'
});
/* uso da área: [nome, glifo, cor da categoria]. A cor segue a lógica: pasto verde, lavoura âmbar, animais marrom, edificação cinza-azulado, água azul */
var AREA_CAT = { pasto: '#3c9a4a', lavoura: '#c99200', horta: '#5fae4f', animal: '#8d5a3c', mata: '#2e6b3a', edif: '#546e7a', agua: '#1e88e5', outro: '#607d8b' };
var AREA = {
  pasto: ['Pastagem', 'pasto', AREA_CAT.pasto], milho: ['Milho', 'milho', AREA_CAT.lavoura], soja: ['Soja / feijão', 'soja', AREA_CAT.lavoura],
  cana: ['Cana', 'cana', AREA_CAT.lavoura], cafe: ['Café', 'cafe', AREA_CAT.lavoura], horta: ['Horta', 'horta', AREA_CAT.horta],
  corte: ['Gado de corte', 'corte', AREA_CAT.animal], leite: ['Gado de leite', 'leite', AREA_CAT.animal], ovelha: ['Ovinos', 'ovelha', AREA_CAT.animal],
  cavalo: ['Cavalos', 'cavalo', AREA_CAT.animal], mata: ['Mata / reserva', 'mata', AREA_CAT.mata], outro: ['Outro', 'outro', AREA_CAT.outro],
  curral: ['Curral', 'curral', AREA_CAT.animal], aprisco: ['Aprisco / estábulo', 'aprisco', AREA_CAT.animal], galinheiro: ['Galinheiro', 'galinheiro', AREA_CAT.animal],
  pocilga: ['Pocilga', 'pocilga', AREA_CAT.animal], casa: ['Casa', 'casa', AREA_CAT.edif], galpao: ['Galpão', 'galpao', AREA_CAT.edif],
  maquinas: ['Garagem de máquinas', 'maquinas', AREA_CAT.edif], deposito: ['Depósito', 'deposito', AREA_CAT.edif], silo: ['Silo', 'silo', AREA_CAT.edif],
  acude: ['Açude / represa', 'acude', AREA_CAT.agua], estr: ['Outra estrutura', 'estr', AREA_CAT.edif]
};
var AREA_K = { p: ['pasto', 'milho', 'soja', 'cana', 'cafe', 'horta', 'corte', 'leite', 'ovelha', 'cavalo', 'mata', 'outro'], e: ['curral', 'aprisco', 'galinheiro', 'pocilga', 'casa', 'galpao', 'maquinas', 'deposito', 'silo', 'acude', 'estr'] };
/* importância dos marcadores: 1 = sempre visível de longe, 3 = só de perto */
var MK_PRI = { atencao: 1, poco: 1, combustivel: 1, porteira: 2, bebedouro: 2, cocho: 2, saleiro: 2, caixa: 2, bomba: 2, energia: 2, solar: 2, ponte: 2, antena: 3, camera: 3, interruptor: 3, arvore: 3, outro: 3, aspersor: 3 };

/* tipos de marcador: [cor, glifo, nome] */
var MK = {
  camera: ['#7c5cff', 'camera', 'Câmera'],
  interruptor: ['#f2a900', 'interruptor', 'Interruptor / luz'],
  bebedouro: ['#1e90ff', 'bebedouro', 'Bebedouro'],
  aspersor: ['#00a6a6', 'aspersor', 'Aspersor'],
  bomba: ['#c0392b', 'bomba', 'Bomba / registro'],
  porteira: ['#8d6e63', 'porteira', 'Porteira'],
  cocho: ['#a1887f', 'cocho', 'Cocho'],
  saleiro: ['#6d8b74', 'saleiro', 'Saleiro'],
  poco: ['#3f6fb5', 'poco', 'Poço'],
  caixa: ['#0288d1', 'caixa', "Caixa d'água"],
  energia: ['#ef6c00', 'energia', 'Energizador / cerca elétrica'],
  solar: ['#1565c0', 'solar', 'Placa solar'],
  combustivel: ['#5d4037', 'combustivel', 'Combustível'],
  antena: ['#546e7a', 'antena', 'Antena / internet'],
  arvore: ['#2e7d32', 'arvore', 'Árvore'],
  ponte: ['#795548', 'ponte', 'Ponte / mata-burro'],
  atencao: ['#d32f2f', 'atencao', 'Atenção / perigo'],
  outro: ['#607d8b', 'outro', 'Outro']
};

/* ícones de "minha posição" */
var ME_ICONS = {
  ponto: 'Ponto azul (padrão)', seta: 'Seta de navegação', pessoa: 'Pessoa a pé', cavalo: 'Cavalo',
  trator: 'Trator', trator_impl: 'Trator com implemento', colheitadeira: 'Colheitadeira', pulverizador: 'Pulverizador',
  caminhonete: 'Caminhonete', carro: 'Carro', caminhao: 'Caminhão', moto: 'Moto', quadriciclo: 'Quadriciclo',
  bicicleta: 'Bicicleta', drone: 'Drone'
};
var ME_NOFLIP = { seta: 1, pessoa: 1, drone: 1, ponto: 1 };

/* svg completo: kind 'pin' (gota com ponta na coordenada), 'badge' (círculo), 'flat' (só o glifo) */
function glyphSvg(key, color, kind, flip) {
  var g = (GLYPH[key] || GLYPH.outro).replace(/#BG/g, color);
  if (flip) g = '<g transform="translate(24 0) scale(-1 1)">' + g + '</g>';
  if (kind === 'pin') return '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="52" viewBox="0 0 40 52"><path d="M20 50.5C20 50.5 3 31.5 3 19.5a17 17 0 0 1 34 0c0 12-17 31-17 31z" fill="' + color + '" stroke="#fff" stroke-width="3"/><g transform="translate(8.4 8) scale(.97)" fill="#fff">' + g + '</g></svg>';
  if (kind === 'tile') return '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"><rect x="2" y="2" width="36" height="36" rx="10" fill="' + color + '" stroke="#fff" stroke-width="3"/><g transform="translate(7.4 7.4) scale(1.05)" fill="#fff">' + g + '</g></svg>';
  if (kind === 'badge') return '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="' + color + '" stroke="#fff" stroke-width="3"/><g transform="translate(7.4 7.4) scale(1.05)" fill="#fff">' + g + '</g></svg>';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="#fff">' + g + '</svg>';
}
if (typeof module !== 'undefined') module.exports = { GLYPH: GLYPH, MK: MK, AREA: AREA, ME_ICONS: ME_ICONS, glyphSvg: glyphSvg };
