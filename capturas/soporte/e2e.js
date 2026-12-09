const { etapa, caja } = require('./captura');
require('cypress-real-events');

// Disponibles en todos los specs sin importar nada.
globalThis.etapa = etapa;
globalThis.caja = caja;

// Los errores de los scripts de la aplicación documentada no deben cortar las capturas.
Cypress.on('uncaught:exception', () => false);
