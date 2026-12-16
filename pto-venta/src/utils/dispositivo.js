// true en PC (mouse/trackpad): ahí conviene enfocar inputs solos.
// En táctil no, porque abre el teclado y tapa la pantalla.
export const conPunteroFino = () =>
    typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: fine)').matches);
