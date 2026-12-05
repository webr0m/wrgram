# Público de WRGram y acceso a Telegram

Actualizado el 5 de diciembre de 2026 para beta40.

WRGram se dirige a personas de 17 años o más. Android, escritorio y web abren directamente el acceso de Telegram, sin pedir fecha de nacimiento ni residencia. La clasificación de contenido de Google Play depende de IARC y puede variar por región; no representa una verificación de edad.

Se conserva cualquier requisito de registro y los términos que entrega Telegram. Sus condiciones actuales exigen 18 años para registrarse en la UE, Reino Unido y Australia: https://telegram.org/tos.

## Migración

- Android elimina, cuando es posible, el antiguo archivo `age-access.v1.enc`. No abre ni cambia las claves o las sesiones de TDLib. Un recibo ausente, roto, denegado o caducado no bloquea el inicio de sesión ni caduca una sesión ya conectada.
- El gateway web elimina el antiguo `age-access.v1.json`. Los nombres RPC `access.countries` y `access.declare` permanecen para compatibilidad con clientes anteriores; devuelven lista vacía/acceso disponible sin leer ni guardar los datos de la declaración. La autenticación por sesión sigue siendo obligatoria.
- El punto de entrada nativo antiguo redirige al login. La interfaz compartida no importa ni dibuja el formulario retirado.
- Ya no se ofrece «Actualizar edad o residencia» en Ajustes. Se mantienen privacidad, términos y soporte.
- El bloqueo con PIN/biometría, la autenticación de Telegram, la selección de cuenta y las protecciones de capturas son independientes y se conservan.

## Historia

Hasta beta39 existía una autodeclaración local: el permiso vencía a los 30 días y una denegación retenía el acceso durante 24 horas. Era una política de producto, no una verificación de identidad. Esos recibos y temporizadores ya no deciden el acceso en beta40.

## Declaraciones de Play Store

La audiencia debe reflejar el público de 17 años o más utilizando las franjas disponibles de Play Console. La clasificación IARC se contesta según las funciones y el contenido reales, sin forzar un resultado numérico ni declarar una verificación que la app no realiza. La publicación y los valores efectivamente guardados se documentan en la validación de la entrega.
