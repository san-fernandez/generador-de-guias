// Recorrido de capturas de la guía de ejemplo. `etapa` y `cy.captura` los provee el generador.
// Sin "url" en guia.json, cy.visit() abre archivos relativos a la carpeta del proyecto.

describe('Guía de ejemplo: préstamos', () => {
  etapa('prestamo', () => {
    cy.visit('sitio/index.html');
    cy.captura('p01_formulario', '#nuevo', [
      { sel: '#socio', n: '1' },
      { sel: '#libro', n: '2' },
      { sel: '#plazo', n: '3' },
      { sel: '#registrar', n: '4' },
    ]);

    cy.get('#socio').type('1302 · Funes, Agustina');
    cy.get('#libro').type('Rayuela');
    cy.get('#plazo').select('7');
    cy.get('#registrar').click();
    cy.get('.aviso-flotante').should('be.visible');
    cy.captura('p02_registrado', '#vigentes', [
      { sel: 'tr.nueva', n: '1', margen: 2 },
      { sel: 'tr.nueva td:nth-child(3)', n: '2' },
    ]);
  });

  etapa('renovar', () => {
    cy.captura('p03_renovar', '#vigentes', [
      { sel: () => Cypress.$('.estado.vencido').closest('tr'), n: '1', margen: 2 },
      { sel: () => Cypress.$('.estado.vencido').closest('tr').find('button'), n: '2' },
    ]);
  });
});
