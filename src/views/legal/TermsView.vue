<script setup lang="ts">
import LegalPage from '@/components/legal/LegalPage.vue';
import MailLink from '@/components/legal/MailLink.vue';
import { dataSources, legalEntity } from '@/legal/entity';
</script>

<template>
  <LegalPage title="Condiciones de uso" subtitle="Reglas del servicio para clubes, cuerpo técnico, jugadores y visitantes.">
    <section>
      <h2>1. Titular y objeto</h2>
      <p>
        Tercer Tiempo es un servicio de <strong>{{ legalEntity.name }}</strong>, NIF {{ legalEntity.nif }}, con domicilio en
        {{ legalEntity.address }} y correo de contacto <MailLink :email="legalEntity.email" />.
        Estas condiciones regulan el acceso y el uso de la plataforma (web y API). Al crear una cuenta o utilizar el servicio
        aceptas estas condiciones y la <RouterLink to="/privacidad">política de privacidad</RouterLink>. Si no estás de
        acuerdo, no utilices el servicio.
      </p>
    </section>

    <section>
      <h2>2. Qué ofrece el servicio</h2>
      <p>Tercer Tiempo está pensado para equipos de categoría absoluta: amateur, regional y nacional.</p>
      <ul>
        <li><strong>Sin cuenta</strong>: calendarios, resultados, clasificaciones y actas oficiales de las ligas, de 1.ª RFEF a 3.ª AsturFútbol, a partir de fuentes públicas (apartado 9); el previsor de cada liga; la plantilla publicada y el cuerpo técnico de cada equipo (con sus tarjetas y sanciones), y los árbitros de cada categoría con las notas que les ponen los equipos.</li>
        <li><strong>Con cualquier cuenta</strong>: el buscador, la ficha de cada jugador con sus actas oficiales y el perfil de cada técnico con sus equipos, su balance y sus tarjetas de la temporada.</li>
        <li><strong>Para clubes</strong>: sus equipos y su cuerpo técnico temporada a temporada, la licencia del club con su espacio de vídeo, los pases de partido (apartado 7), la taquilla de sus partidos en casa (también en directo desde la puerta), la agenda de todos sus equipos junta, la nota al equipo arbitral de sus partidos y la consulta de todo lo de sus plantillas, que lleva su cuerpo técnico.</li>
        <li><strong>Para el cuerpo técnico</strong>: la plantilla con fichas, fotos y jugadores a prueba; el acta interna de cada partido con una nota calculada; el vídeo del partido y su análisis automático; estadísticas y comparador; las lesiones con sus documentos médicos; entrenamientos con ejercicios y asistencia; convocatorias con su cita; las sanciones de liga de cada jugador y quién llega apercibido; las previas de los partidos y la nota al árbitro de cada partido.</li>
        <li><strong>Para jugadores</strong>: sus cifras, con su puesto frente a sus compañeros, sus entrenamientos y su asistencia (con aviso cuando va a faltar), sus convocatorias para firmarlas, sus avisos y su perfil.</li>
        <li><strong>Para jugadores y cuerpo técnico, con club o sin él</strong>: herramientas propias de la cuenta, que no son de ningún club: el seguimiento de equipos y jugadores con notas privadas y, el cuerpo técnico, su biblioteca de ejercicios, la planificación de sus sesiones y la previa de cualquier partido (apartados 3 y 4).</li>
      </ul>
    </section>

    <section>
      <h2>3. Cuentas</h2>
      <ul>
        <li>Hay tres tipos de cuenta: <strong>club</strong>, <strong>cuerpo técnico</strong> y <strong>jugador</strong>. El tipo no se puede cambiar después del alta.</li>
        <li>Las cuentas de jugador y de cuerpo técnico se pueden crear <strong>sin club</strong>, sin ningún código. Una cuenta sin club no pertenece a ningún club ni tiene ficha en ninguna plantilla, y no ve nada interno de ninguno (plantillas, actas internas, vídeos, entrenamientos, convocatorias ni lesiones) salvo lo que abra un pase de partido (apartado 7). Entra en un club cuando este la nombra y canjea su código de acceso (cuerpo técnico) o cuando le entrega el código personal de su ficha (jugador).</li>
        <li>Para crear una cuenta, de cualquier tipo, tienes que ser <strong>mayor de edad</strong>. De momento Tercer Tiempo no admite cuentas de menores ni equipos de categorías inferiores.</li>
        <li>Quien registra una cuenta de club declara estar facultado para actuar en nombre de esa entidad y para nombrar a su cuerpo técnico.</li>
        <li>Darse de alta no verifica la cuenta. Al terminar el alta te mandamos al correo con el que te has dado de alta un enlace que vale 7 días; al abrirlo, la cuenta (de club, de cuerpo técnico o de jugador) queda <strong>verificada</strong> desde ese momento. Si no te llega o caduca, puedes pedir otro desde tu cuenta. La <strong>insignia de verificado</strong> sale junto al nombre del club y de sus equipos, del técnico o del jugador, con la fecha desde la que lo está, e indica que esa cuenta ha confirmado su correo y está dentro de Tercer Tiempo; se retira si deja de constar que la cuenta es de quien dice ser. No supone que Tercer Tiempo respalde lo que publica.</li>
        <li>Los datos facilitados deben ser veraces y mantenerse actualizados. Eres responsable de la confidencialidad de tu contraseña y de todo lo que se haga con tu cuenta. No marques «Mantener la sesión iniciada» en un dispositivo que compartes: la sesión seguiría abierta en él hasta 30 días sin usarla. «Salir» la cierra, y cambiar la contraseña cierra todas las de tu cuenta. Si la olvidas, «¿Has olvidado tu contraseña?» en «Entrar» te manda al correo de tu cuenta un enlace para poner otra: cuida el acceso a ese correo, porque con él se puede cambiar tu contraseña.</li>
        <li>Si activas las <strong>notificaciones</strong> en un dispositivo, sus avisos (con nombres de partidos, equipos y jugadores) pueden verse en su pantalla de bloqueo: no las actives en uno que compartes. Un navegador recibe las de una sola cuenta, y «Salir» las desactiva en él.</li>
        <li>Los <strong>códigos de acceso</strong> (club → técnico) y los <strong>códigos de invitación</strong> (técnico → jugador) son personales: entregarlos a quien no corresponde es responsabilidad de quien los facilita. Cada código de acceso se canjea una sola vez y caduca con el nombramiento.</li>
      </ul>
    </section>

    <section>
      <h2>4. Clubes, cuerpo técnico y plantillas</h2>
      <ul>
        <li>El club gestiona sus equipos y consulta todo lo de sus plantillas, pero no las lleva. El cuerpo técnico con un nombramiento vigente del club gestiona la plantilla de su equipo: fichas, agenda, actas, vídeos, lesiones, entrenamientos y convocatorias. Los nombramientos no superan la temporada; el club puede acortarlos, prorrogarlos o revocarlos en cualquier momento.</li>
        <li>El club y su cuerpo técnico son responsables de la licitud y la exactitud de los datos que introducen sobre sus jugadores y sobre los jugadores a prueba, y de informarles de que usan Tercer Tiempo.</li>
        <li>Con la licencia del club vigente, la cuenta del club puede llevar la <strong>taquilla</strong> de los partidos que sus equipos juegan en casa, los de la liga y los que el club añade a mano porque la liga no los trae (amistosos, copa, torneos...): el día del partido la abre y apunta a cada persona que entra (con su tipo de entrada o sin entrada) hasta cerrarla y, con la taquilla cerrada, puede apuntar o corregir a mano cuántas personas asistieron, cada tipo de entrada con su precio y las vendidas, y unas notas. Es información del club: solo la ve, la corrige, la borra y la exporta la cuenta del club, nunca su cuerpo técnico ni sus jugadores. Sin licencia vigente no se puede ver, apuntar ni exportar, pero lo apuntado se conserva hasta que se renueve. Un partido añadido por el club solo sirve para su taquilla: no cuenta en la clasificación ni en las estadísticas, y el club puede cambiarlo o borrarlo (con su taquilla) mientras no esté abierta. El club responde de su exactitud y de no anotar en ella datos de personas.</li>
        <li>Para cobrar en la puerta, el club puede sacar un <strong>enlace de la puerta</strong> de cada partido y dárselo a quien vaya a cobrar, que lo abre sin cuenta. Con él solo se ve y se lleva la taquilla de ese partido: abrirla el día del partido, apuntar a quien entra y cerrarla; cambiar los tipos de entrada, volver a abrirla y corregirla solo puede la cuenta del club. Vale hasta el final del día siguiente al del partido, y el club puede quitarlo o cambiarlo por otro cuando quiera. El club responde de a quién se lo da y de lo que se apunte con él.</li>
        <li>Si en una plantilla figura excepcionalmente un menor de edad, el club debe contar con la autorización de sus padres o tutores para tratar sus datos en Tercer Tiempo. El menor no puede tener cuenta.</li>
        <li>Las observaciones del acta, los motivos de las faltas y las notas de los jugadores a prueba deben referirse únicamente al juego. No se admiten comentarios ofensivos, discriminatorios ni ajenos al rendimiento deportivo, ni datos de salud fuera de la lesión.</li>
        <li>Las plantillas son privadas. Abrirlas a solicitudes y dar pases de sus partidos es una decisión del club y de su cuerpo técnico, que asumen sus consecuencias frente a sus jugadores.</li>
        <li>Cuando un nombramiento caduca o se revoca, el técnico pierde el acceso; lo que registró se conserva como datos de la plantilla.</li>
        <li>La gestión de la plantilla requiere la <strong>licencia del club</strong>: empieza con una prueba gratuita, se contrata de forma mensual o anual con los técnicos y las ampliaciones del espacio de vídeo (apartado 6) que se quieran añadir y se puede cancelar sin permanencia, manteniendo el acceso hasta el final de lo pagado. El precio y las condiciones se muestran antes de contratar.</li>
        <li>Las herramientas propias de las cuentas de jugador y de cuerpo técnico (apartado 2) van incluidas mientras la cuenta pertenezca a una plantilla de un club con la licencia vigente. Sin ella requieren la <strong>licencia individual</strong> de jugador o de entrenador: empieza con un mes de prueba gratuita, sin tarjeta y una sola vez por cuenta; se contrata de forma mensual o anual y se puede cancelar sin permanencia, manteniendo el acceso hasta el final de lo pagado. El precio y las condiciones se muestran antes de contratar. Si caduca, lo guardado (seguimientos, notas, ejercicios y sesiones) se conserva sin borrarse y vuelve a estar disponible al renovarla o al entrar en un club con licencia. Si entras en un club con licencia teniendo la individual contratada, su renovación no se para sola: puedes cancelarla en «Precios».</li>
        <li>Las notas del seguimiento solo las ve quien las escribe: ni el equipo o el jugador seguido ni su club. Deben referirse al juego, con las mismas reglas que las observaciones del acta. Seguir a un jugador solo muestra lo público de su ficha (sus números según las actas oficiales y los partidos de su equipo); si su club lo retira de la plantilla publicada, deja de verse.</li>
      </ul>
    </section>

    <section>
      <h2>5. Entrenamientos, convocatorias, lesiones y sanciones</h2>
      <ul>
        <li>El cuerpo técnico planifica los entrenamientos y anota la asistencia; el jugador puede avisar de que va a faltar y por qué. Los jugadores a prueba se apuntan con su nombre y unas notas, y pasan a la plantilla cuando se les hace ficha.</li>
        <li>Las convocatorias las envía el cuerpo técnico: a cada jugador con cuenta le llega un aviso de si va o no, y el cuerpo técnico ve cuándo le ha llegado, cuándo la ha abierto y si la ha firmado. Enviada, la lista queda fija: para cambiarla, el cuerpo técnico la modifica a propósito y solo se avisa a quien entra o sale (y a todos los convocados si cambia la cita).</li>
        <li>
          Si la crónica de un partido cuenta que un jugador de la plantilla se lesionó, Tercer Tiempo avisa al club y a su cuerpo
          técnico con una <strong>posible lesión</strong>, que solo ven ellos. Es un aviso, no una lesión: no cuenta hasta que la
          registran (con el formulario de siempre, ya relleno, y con el consentimiento del jugador como cualquier lesión) o la
          enlazan con la lesión que el jugador ya tiene abierta, si es la misma, y
          puede equivocarse, por un error de la crónica o al leerla; quien la registra comprueba antes que es cierta. Si no lo
          es, se descarta y no se vuelve a proponer.
        </li>
        <li>Las lesiones las anota el cuerpo técnico, y el club las consulta; mientras dura la baja, el jugador no entrena ni puede ir convocado. Los días de baja se cuentan desde la fecha del parte hasta el alta, que no puede ser posterior a hoy; una recaída se registra como lesión nueva enlazada a la anterior (en el mismo sitio del cuerpo, salvo que se diga otro), y la ficha de cada jugador guarda su historial de lesiones superadas, también de otras temporadas en el club. Cada lesión dice qué es y dónde fue en el cuerpo, con lo que pregunta su tipo (el músculo, el hueso, qué rodilla y qué ligamento, el tendón…), el lado y, si se sabe, el grado y cómo se produjo; los tipos de lesión y los sitios del cuerpo que se ofrecen los mantiene el administrador de la plataforma, y retirar uno no cambia las lesiones que ya lo tienen. Cada lesión puede decir también cuándo fue, un partido o un entrenamiento de su equipo, y entonces el parte no puede ser anterior a ese día: el acta de ese partido la enseña como registrada y, en ese entrenamiento, el jugador cuenta como que vino. Si al empezar la temporada sigue lesionado, la lesión pasa a su plantilla de la temporada nueva con la misma fecha del parte y se lleva desde allí. Sus documentos médicos (radiografías, informes) solo pueden subirse con el <strong>consentimiento expreso del jugador</strong> y solo los abren el club, su cuerpo técnico y el propio jugador; sus compañeros solo ven que está lesionado.</li>
        <li>
          <strong>Sanciones de liga</strong>: Tercer Tiempo calcula con las tarjetas de las actas quién no puede jugar cada partido de liga
          (la 5.ª amarilla, la 10.ª, la 15.ª… y cada expulsión cuestan el siguiente partido; las dos amarillas de una doble amarilla
          no suman para esa cuenta, porque ya se castigan con la expulsión) y no deja convocarle ni ponerle en el acta
          como que jugó. Usa el acta oficial cuando está cerrada y, mientras tanto, la interna. Cuando el comité de competición
          publica en la web de la federación la sanción de un jugador, cuentan los partidos que pone (una roja directa puede costar
          varios) y se avisa al jugador, a su cuerpo técnico y a su club; hasta entonces, el mínimo de las tarjetas. Es una ayuda:
          esa publicación puede tardar en leerse o no leerse, y prevalecen siempre las resoluciones del comité de competición, que el
          club debe comprobar antes de alinear a un jugador: Tercer Tiempo no responde de una alineación indebida.
        </li>
        <li>
          <strong>Cambios de horario</strong>: antes de un partido (o con él aplazado), la cuenta del club o un técnico con licencia
          de cualquiera de los dos equipos puede proponer otra fecha y hora; el otro equipo la acepta, propone otra o la rechaza, y
          entre medias se escriben. Los mensajes deben limitarse al partido y se moderan como los comentarios. Cuando uno acepta
          la propuesta del otro, los dos clubes quedan de acuerdo y Tercer Tiempo manda el acuerdo, en su nombre, al correo de la
          federación que tenga configurado su ámbito (con copia y respuesta a los dos clubes, sin los mensajes); si no lo tiene,
          los clubes lo descargan y lo presentan ellos. Es un trámite que facilita la plataforma: el cambio solo vale cuando lo
          aprueba la federación, que lo publica en el calendario de la competición, y la fecha del partido en Tercer Tiempo es
          siempre la de ese calendario. Tercer Tiempo no responde de que la federación lo admita, lo tramite a tiempo o reciba el
          correo; cada club debe confirmarlo con ella.
        </li>
      </ul>
    </section>

    <section>
      <h2>6. Contenidos que suben los usuarios y vídeos</h2>
      <ul>
        <li>Conservas los derechos sobre los contenidos que subes (vídeos, fotos, documentos, observaciones, fichas). Concedes a Tercer Tiempo una licencia no exclusiva, mundial y gratuita para alojarlos, reproducirlos, transmitirlos y mostrarlos en la plataforma con el único fin de prestar el servicio, durante el tiempo que permanezcan en ella.</li>
        <li>Quien sube un vídeo o una foto garantiza que tiene derecho a hacerlo: que lo ha grabado él o su club, que no vulnera derechos de terceros y que cuenta con el <strong>consentimiento para la grabación y su difusión</strong> de las personas que aparecen.</li>
        <li>El vídeo se puede <strong>analizar automáticamente</strong>: el analizador sigue a los jugadores y el balón, distingue los equipos por el color de la camiseta y reconoce a cada jugador por su dorsal cruzado con el acta oficial (y, si no se le ve el número, por su aspecto comparado con los momentos del mismo partido en que sí se le leyó), sin reconocimiento facial, y propone acciones para el acta. Es una propuesta: el cuerpo técnico la revisa antes de volcarla y nada cuenta hasta que guarda el acta. Cada análisis queda con el nombre y la versión del analizador que lo hizo, también en los datos del equipo que se vuelquen de él. Cada acción propuesta guarda el segundo del vídeo en que pasó, para que quien puede ver el vídeo la vea en ese momento, sin guardar aparte ningún trozo del vídeo. De cada jugador de la propuesta, de los dos equipos, se guarda una imagen sacada del vídeo para que el cuerpo técnico sepa quién es; la ven el club y el cuerpo técnico del equipo, y se borra con el vídeo.</li>
        <li>Al subirlo, el vídeo toma el nombre del partido (los dos equipos y la fecha), sea cual sea el nombre del archivo.</li>
        <li>Para subirlo, el vídeo tiene que ser MP4 (H.264) o WebM, de hasta 20 GB y caber en el espacio de vídeo del club; antes de subirlo se comprueba en tu navegador y se te dice si es apto y qué le falta. Se recomienda grabarlo en horizontal, al menos en 1080p. La subida sigue mientras usas la plataforma, pero se para si cierras o recargas la pestaña: lo que ya ha llegado se guarda 24 horas para continuar con el mismo archivo.</li>
        <li>Los vídeos de todos los equipos de un club comparten el <strong>espacio de vídeo</strong> que incluye la licencia del club, también durante la prueba. Cuenta lo que ocupa cada vídeo (lo que ocupe ya comprimido, cuando el servidor lo comprime) y lo que reservan las subidas en curso; con el espacio lleno no se pueden subir más vídeos hasta borrar alguno o ampliarlo, y un vídeo que no cabe no se empieza a subir. La plataforma avisa al club cuando sus vídeos pasan del 80 % y del 95 % del espacio y cuando un vídeo no ha cabido. Con la licencia contratada, el club puede ampliarlo por bloques: lo que añade vale al momento y se cobra la parte que queda hasta la renovación; lo que quita reduce el espacio al momento y se deja de pagar en la renovación, nunca por debajo de lo que ocupan sus vídeos. Reducir el espacio, cancelar la renovación o que caduque la licencia no borra ningún vídeo. El precio de cada ampliación se muestra antes de contratarla.</li>
        <li>La cuenta del club ve lo que ocupa cada uno de sus equipos y cada vídeo, quién lo subió y cuándo, y las subidas en curso, y puede comprobarlo con el almacén de los archivos.</li>
        <li>Cada vídeo muestra a quien puede verlo cuántas personas lo han visto; quien lo subió (mientras siga en el cuerpo técnico) y el club del equipo ven además quién, cuándo y cuántas veces. Verlo dentro de la plataforma, también con un pase, queda apuntado para eso; lo que ven quien lo subió y el club no cuenta.</li>
        <li>Está prohibido subir contenidos ilícitos, ofensivos, que vulneren la intimidad o el honor de alguien, o que incluyan música u otras obras sin licencia.</li>
        <li>Tercer Tiempo puede retirar cualquier contenido que incumpla estas condiciones o a requerimiento de un afectado o de una autoridad, y puede eliminar los vídeos de plantillas inactivas avisando con antelación.</li>
      </ul>
    </section>

    <section>
      <h2>7. Pases de un partido (acta interna y vídeo)</h2>
      <ul>
        <li>El acta interna y el vídeo de un partido solo los ven el club, su cuerpo técnico y sus jugadores vinculados. Cualquier otra persona, también una cuenta sin club, necesita un <strong>pase de ese partido</strong> que le dé el club, a iniciativa propia o aprobando su solicitud.</li>
        <li>El club o su cuerpo técnico pueden entregar el pase como un código o <strong>mandarlo a una cuenta concreta</strong> de la plataforma (un club, un técnico o un jugador), elegida entre las que les deja buscar la plataforma. Un pase mandado a una cuenta, o que salió de su solicitud, solo puede canjearlo esa cuenta, que lo encuentra en «Mis pases» con un aviso; si tiene precio, lo paga al canjearlo, y nadie está obligado a canjear un pase que no ha pedido.</li>
        <li>Cada pase es un código de <strong>un solo uso</strong>: al canjearlo queda ligado a la cuenta que lo canjea, de forma <strong>personal e intransferible</strong>, para verlo dentro de la plataforma. El pase del acta la abre entera y en solo lectura (cada jugador que está en ella, con todas sus casillas, y los datos del equipo), sin las notas privadas del cuerpo técnico. Solo incluye la descarga del vídeo si el club la autoriza expresamente; en ningún caso permite la difusión ni el uso comercial.</li>
        <li>Cada club fija el precio de sus pases (puede ser gratuito), impuestos incluidos, y se paga al canjear el código mediante la pasarela de pago. De cada venta, el <strong>60 %</strong> corresponde al club y el <strong>40 %</strong> a Tercer Tiempo por la gestión de la plataforma. Tercer Tiempo emitirá la factura correspondiente.</li>
        <li>Solo puede poner precio a sus pases el club que tiene <strong>activa su cuenta de cobro</strong> en la pasarela de pago. Mientras no la tenga, o mientras la pasarela la revise o le pida más datos, sus pases solo pueden ser gratuitos, y un pase con precio que ya hubiera dado no se puede canjear hasta que la cuenta vuelva a estar activa: nunca se cobra un pase cuya parte no pueda llegar al club.</li>
        <li>La parte del club de cada venta se suma en ese momento a su <strong>saldo</strong> en la plataforma. El club la cobra en su cuenta bancaria con «Cobrar», de una vez y a partir de <strong>20 €</strong>, a través de la pasarela de pago, en la que da de alta su cuenta de cobro con sus datos fiscales y bancarios. Tercer Tiempo no guarda el número de cuenta: solo sus cuatro últimos dígitos, para reconocerla.</li>
        <li>Si el saldo pasa <strong>80 días</strong> sin cobrarse, se manda solo a la cuenta de cobro del club. Si la pasarela o el banco devuelven un cobro, el importe vuelve al saldo. Cada venta, cada cobro y cada cobro devuelto quedan registrados, y el club los ve en sus pases.</li>
        <li>Como consumidor, dispones de un plazo de desistimiento de 14 días; al canjear el pase consientes expresamente que el contenido digital se te suministre de inmediato y reconoces que pierdes el derecho de desistimiento. Si el contenido se elimina o deja de estar disponible por causa de Tercer Tiempo o del club, se te reembolsará el importe.</li>
        <li>Mientras nadie lo haya canjeado, el club o su cuerpo técnico pueden revocar un pase: el código deja de valer. Un pase ya canjeado, de pago o gratuito, no se puede revocar: quien lo canjeó conserva lo que abre.</li>
      </ul>
    </section>

    <section>
      <h2>8. Notas a los árbitros</h2>
      <ul>
        <li>El club y su cuerpo técnico pueden poner a cada árbitro de los partidos de su equipo una nota de 0 a 10, con un comentario si quieren, o dejar constancia de que no votan. La nota es definitiva después de confirmarla dos veces.</li>
        <li>Las notas y los comentarios son públicos en la ficha del árbitro, con el nombre del club o del técnico que los puso.</li>
        <li>Los comentarios deben referirse solo a la actuación arbitral y ser respetuosos. Se filtran las palabras prohibidas y la administración puede retirar los que no respeten estas normas; la nota se mantiene.</li>
      </ul>
    </section>

    <section>
      <h2>9. Datos deportivos de fuentes públicas</h2>
      <p>Los calendarios, resultados, clasificaciones, plantillas publicadas y actas oficiales proceden de:</p>
      <ul>
        <li v-for="source in dataSources" :key="source.name">
          <a :href="source.url" target="_blank" rel="noopener">{{ source.name }}</a>: {{ source.what }}.
        </li>
      </ul>
      <p>
        Tercer Tiempo cuenta con los servicios de <strong>FútbolAsturiano, diario independiente digital del fútbol
        asturiano</strong> (<a href="https://www.futbolasturiano.es" target="_blank" rel="noopener">futbolasturiano.es</a>),
        que autoriza el uso de sus calendarios, resultados, clasificaciones, plantillas publicadas y escudos de los equipos.
      </p>
      <p>
        Tercer Tiempo no es un servicio oficial de la Real Federación de Fútbol del Principado de Asturias ni está vinculado a
        ella, y no garantiza la exactitud, integridad ni actualidad de esos datos. En caso de discrepancia prevalece el acta
        oficial publicada por la federación, que se enlaza desde cada partido. Los nombres y escudos de clubes y competiciones
        se utilizan únicamente para identificarlos y pertenecen a sus titulares.
      </p>
    </section>

    <section>
      <h2>10. La nota calculada y las estadísticas</h2>
      <p>
        La nota de cada jugador en un partido se calcula automáticamente con los datos del acta interna, la posición y el
        resultado, según una fórmula fija y pública en la pantalla del acta. Es una referencia orientativa para el propio club
        y el jugador: no es una valoración oficial ni sirve de base para ninguna decisión con efectos jurídicos.
      </p>
    </section>

    <section>
      <h2>11. Uso aceptable</h2>
      <ul>
        <li>No accedas a plantillas, actas, vídeos o documentos a los que no tengas derecho, ni intentes eludir la privacidad de una plantilla o los tickets de reproducción.</li>
        <li>No utilices la plataforma ni su API de forma automatizada o masiva (extracción de datos, rastreo, reventa) sin autorización escrita.</li>
        <li>No uses las notas a los árbitros, los comentarios, las observaciones, los motivos de falta ni las notas del seguimiento para insultar, acosar o difamar a nadie.</li>
        <li>No subas contenidos ilícitos ni suplantes a otra persona, club o entidad.</li>
        <li>No interfieras con el funcionamiento del servicio ni intentes acceder a sus sistemas.</li>
      </ul>
    </section>

    <section>
      <h2>12. Propiedad intelectual de la plataforma</h2>
      <p>
        El software, el diseño, los textos propios, las marcas y los gráficos de Tercer Tiempo pertenecen a
        {{ legalEntity.name }} o a sus licenciantes. Se te concede una licencia personal, limitada, no exclusiva y revocable
        para usar el servicio conforme a estas condiciones. Las estadísticas y notas calculadas a partir de las actas de tu
        plantilla son datos de tu club; puedes exportarlos o pedir su portabilidad.
      </p>
    </section>

    <section>
      <h2>13. Disponibilidad y responsabilidad</h2>
      <p>
        Tercer Tiempo se presta «tal cual». Haremos lo razonable para mantenerlo disponible y seguro, pero puede haber
        interrupciones por mantenimiento, fallos de terceros (alojamiento, fuentes de datos, pasarela de pago) o causas
        ajenas. No respondemos de los daños indirectos ni de las decisiones que se tomen a partir de las estadísticas, de las
        notas, de las sanciones calculadas, del análisis del vídeo o de los datos de terceros; en todo caso, nuestra
        responsabilidad frente a un usuario se limita a las cantidades que haya pagado al servicio en los doce meses
        anteriores, salvo en lo que la ley no permita limitar.
      </p>
    </section>

    <section>
      <h2>14. Baja, suspensión y cambios</h2>
      <ul>
        <li>Puedes darte de baja en cualquier momento escribiendo a <MailLink :email="legalEntity.email" />; los datos se tratan según la política de privacidad.</li>
        <li>Podemos suspender o cancelar una cuenta que incumpla estas condiciones, con aviso previo salvo urgencia o requerimiento legal.</li>
        <li>Podemos modificar estas condiciones; avisaremos a los usuarios registrados con antelación razonable y los cambios no se aplicarán retroactivamente a compras ya realizadas.</li>
      </ul>
    </section>

    <section>
      <h2>15. Ley aplicable y reclamaciones</h2>
      <p>
        Estas condiciones se rigen por la legislación española. Para cualquier controversia, los consumidores pueden acudir a
        los juzgados de su domicilio; también puedes utilizar la plataforma europea de resolución de litigios en línea en
        <a href="https://ec.europa.eu/consumers/odr" target="_blank" rel="noopener">ec.europa.eu/consumers/odr</a>. Para el
        resto de usuarios serán competentes los juzgados del domicilio de {{ legalEntity.name }}.
      </p>
    </section>
  </LegalPage>
</template>
