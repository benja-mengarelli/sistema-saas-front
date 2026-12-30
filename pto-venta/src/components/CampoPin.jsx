const PUNTO = '•';

/*
 * Campo de PIN que el navegador NO trata como contraseña.
 *
 * Un input type="password" hace que el navegador (y los gestores de claves)
 * rellenen el campo anterior con el mail de la cuenta y ofrezcan "guardar
 * contraseña" con el PIN. Por eso este campo es de texto común y los puntitos
 * los dibuja la app: el valor real (los números) vive en el estado del padre.
 */
export default function CampoPin({ valor, onCambio, max = 6, className = '', ...resto }) {
    const alCambiar = (e) => {
        const texto = e.target.value;
        // Los puntos que quedan son los dígitos que ya estaban; lo demás es lo nuevo que se tipeó
        const quedan = (texto.match(/•/g) || []).length;
        const nuevos = texto.replace(/•/g, '').replace(/\D/g, '');
        onCambio((valor.slice(0, quedan) + nuevos).slice(0, max));
    };

    return (
        <input
            {...resto}
            className={className}
            type="text" inputMode="numeric" autoComplete="off" autoCorrect="off" spellCheck={false}
            name="pin-operador"
            data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other"
            value={PUNTO.repeat(valor.length)}
            onChange={alCambiar}
        />
    );
}
