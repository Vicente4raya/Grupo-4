function caracteresRut(texto) {
  return (texto.toUpperCase().match(/[0-9K]/g) ?? [])
    .filter((caracter, indice, todos) => caracter !== 'K' || indice === todos.length - 1)
    .slice(0, 9)
    .join('');
}

function formatearRut(input, texto, cursor) {
  const datos = caracteresRut(texto);
  const antesDelCursor = caracteresRut(texto.slice(0, cursor)).length;
  const conGuion = datos.length >= 8;
  input.value = conGuion ? datos.slice(0, -1) + '-' + datos.slice(-1) : datos;
  const posicion = antesDelCursor + Number(conGuion && antesDelCursor > datos.length - 1);
  input.setSelectionRange(posicion, posicion);
}

for (const campo of document.querySelectorAll('[data-rut]')) {
  campo.addEventListener('input', () => formatearRut(campo, campo.value, campo.selectionStart));
  campo.addEventListener('paste', evento => {
    if (!evento.clipboardData) return;
    evento.preventDefault();
    const inicio = campo.value.slice(0, campo.selectionStart);
    const insercion = evento.clipboardData.getData('text');
    const final = campo.value.slice(campo.selectionEnd);
    formatearRut(campo, inicio + insercion + final, inicio.length + insercion.length);
  });
}
