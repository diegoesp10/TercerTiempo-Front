<script setup lang="ts">
import LegalPage from '@/components/legal/LegalPage.vue';
import MailLink from '@/components/legal/MailLink.vue';
import { dataSources, legalEntity } from '@/legal/entity';
</script>

<template>
  <LegalPage title="Política de privacidad" subtitle="Cómo trata Atilen los datos personales, conforme al Reglamento (UE) 2016/679 (RGPD) y la Ley Orgánica 3/2018 (LOPDGDD).">
    <section>
      <h2>1. Responsable del tratamiento</h2>
      <p>
        <strong>{{ legalEntity.name }}</strong>, NIF {{ legalEntity.nif }}, con domicilio en {{ legalEntity.address }}
        (en adelante, «Atilen»). Contacto para cualquier cuestión sobre datos personales:
        <MailLink :email="legalEntity.privacyEmail" />.
      </p>
    </section>

    <section>
      <h2>2. Qué es Atilen y a quién se refieren los datos</h2>
      <p>
        Atilen es una plataforma de gestión de clubes de fútbol de categoría absoluta (amateur, regional y nacional) en
        la que los <strong>clubes</strong> dan de alta a sus equipos y a su cuerpo técnico y llevan su taquilla, sus pases de
        partido y la nota a los árbitros de sus partidos, el <strong>cuerpo técnico</strong> lleva la
        plantilla (actas internas de cada partido, vídeos, lesiones, entrenamientos, asistencia y convocatorias), la plataforma
        compara el acta interna con la oficial de la federación y calcula estadísticas, y cada <strong>jugador</strong> consulta
        sus números, sus entrenamientos y sus convocatorias. Los jugadores y el cuerpo técnico también pueden darse de alta
        <strong>sin club</strong> para seguir equipos y jugadores y, el cuerpo técnico, llevar su propia biblioteca de ejercicios
        y su planificación. Tratamos datos de las personas que crean una cuenta y también de
        personas que no la tienen: jugadores que figuran en las plantillas y en las actas, jugadores a prueba, técnicos
        nombrados por su club, y árbitros y miembros del cuerpo técnico que aparecen en las actas oficiales.
      </p>
    </section>

    <section>
      <h2>3. Datos que tratamos, de dónde salen y para qué</h2>
      <table>
        <thead>
          <tr><th>Datos</th><th>Origen</th><th>Finalidad</th><th>Base jurídica</th></tr>
        </thead>
        <tbody>
          <tr>
            <td data-label="Datos"><strong>Cuenta</strong>: correo electrónico, contraseña (guardada con un resumen irreversible), nombre y apellidos o nombre del club, tipo de cuenta; en jugadores, posición y, si se indica, fecha de nacimiento; los avisos que recibe en la plataforma y los correos que le mandamos sobre su cuenta (el enlace para verificarla, el enlace para poner una contraseña nueva y el aviso de que ha cambiado) y desde cuándo está verificada.</td>
            <td data-label="Origen">El propio usuario al darse de alta; los avisos los genera la plataforma.</td>
            <td data-label="Finalidad">Crear y gestionar la cuenta, identificar al usuario, comprobar que es mayor de edad, verificar la cuenta con el enlace que le mandamos a su correo al darse de alta, mostrarle sus plantillas, estadísticas y avisos, mandarle a su correo un enlace para poner una contraseña nueva cuando lo pide y avisarle de cada cambio de contraseña.</td>
            <td data-label="Base jurídica">Ejecución del contrato (art. 6.1.b RGPD).</td>
          </tr>
          <tr>
            <td data-label="Datos"><strong>Nombramientos</strong>: nombre del técnico, correo opcional, función, equipo, temporada y fechas de validez; código de acceso; historial de equipos del técnico.</td>
            <td data-label="Origen">El club que nombra al técnico.</td>
            <td data-label="Finalidad">Que solo el cuerpo técnico autorizado por el club gestione la plantilla de su equipo durante la temporada, y mostrar en el perfil del técnico los equipos que ha entrenado.</td>
            <td data-label="Base jurídica">Ejecución del contrato con el club e interés legítimo del técnico y del club (art. 6.1.b y f).</td>
          </tr>
          <tr>
            <td data-label="Datos"><strong>Fichas y actas internas</strong>: nombre, posición y foto de cada jugador (si la suben; el recorte de la figura se hace en el propio navegador); por partido, dorsal (el del acta oficial), minutos, titularidad, goles, asistencias, tiros, pases, entradas, intercepciones, despejes, paradas, faltas, pérdidas, recuperaciones, tarjetas y observaciones del técnico.</td>
            <td data-label="Origen">El club y su cuerpo técnico; las fichas pueden importarse de la plantilla publicada por la fuente pública indicada abajo; el jugador puede sugerir correcciones de su línea.</td>
            <td data-label="Finalidad">Llevar el acta interna del equipo y calcular estadísticas individuales y colectivas.</td>
            <td data-label="Base jurídica">Ejecución del contrato con el club y su cuerpo técnico; respecto de los jugadores, interés legítimo del club en analizar el rendimiento deportivo de su propia plantilla (art. 6.1.f), ponderado con la privacidad por defecto del apartado 7.</td>
          </tr>
          <tr>
            <td data-label="Datos"><strong>Entrenamientos y convocatorias</strong>: sesiones y ejercicios; asistencia de cada jugador (vino, faltó, avisó), si contestó él mismo que iba o que no podría ir y cuándo, y el motivo de la falta; jugadores a prueba (nombre y notas); convocatorias: quién va, la cita, la firma del jugador y cuándo le llegó y la abrió.</td>
            <td data-label="Origen">El club y su cuerpo técnico; el jugador, al avisar de una falta o firmar; la llegada y la apertura, automáticamente.</td>
            <td data-label="Finalidad">Organizar los entrenamientos y los partidos del equipo y saber con quién se cuenta.</td>
            <td data-label="Base jurídica">Ejecución del contrato con el club y con el jugador que tiene cuenta; interés legítimo del club respecto de quien no la tiene (art. 6.1.b y f).</td>
          </tr>
          <tr>
            <td data-label="Datos"><strong>Lesiones</strong> (datos de salud): tipo de lesión y dónde fue en el cuerpo (el músculo, el hueso, el tendón, el ligamento, la articulación o la zona, con el lado), su grado y cómo se produjo (con contacto, sin contacto o por sobrecarga), fecha del parte y cuándo se registró, días de baja, vuelta prevista (la de entonces y la actual), alta y recaídas, motivo, dónde se lesionó (el partido o el entrenamiento de su equipo, con su día) y documentos médicos (radiografías, informes). Además, las <strong>posibles lesiones</strong> que cuenta la crónica pública de un partido: la frase que lo cuenta, el minuto en que el jugador dejó el campo según el acta oficial y el enlace a la crónica.</td>
            <td data-label="Origen">El club y su cuerpo técnico. Las posibles lesiones, de las crónicas que publica FútbolAsturiano (futbolasturiano.es) después de cada partido, cruzadas con el acta oficial para saber de qué jugador hablan.</td>
            <td data-label="Finalidad">Saber quién está disponible (un lesionado no entrena ni va convocado), cuándo y dónde se lesionó (en qué partido o entrenamiento), seguir su recuperación (también cuando sigue lesionado al cambiar de temporada) y conservar en su ficha el historial de lesiones superadas (los días reales del parte al alta frente a los previstos), para que el club conozca lo que tardan en recuperarse sus jugadores. Las posibles lesiones solo sirven para avisar al club y a su cuerpo técnico de que quizá tengan que registrar una: no cuentan como lesión (ni en las convocatorias ni en las estadísticas) hasta que la registran, y si no fue así, la descartan.</td>
            <td data-label="Base jurídica">Consentimiento explícito del jugador (art. 9.2.a RGPD), que el club o su cuerpo técnico deben recabar antes de anotar la lesión o subir sus documentos. Se puede retirar en cualquier momento (apartado 10). Una posible lesión de la crónica no se registra como lesión sin ese consentimiento: hasta entonces es solo un aviso al club con lo que la crónica ya ha publicado, y se borra a los 60 días (apartado 11).</td>
          </tr>
          <tr>
            <td data-label="Datos"><strong>Sanciones de liga</strong>: las amarillas del ciclo que lleva cada jugador (de qué jornadas son y cuáles no cuentan); si un jugador o alguien del cuerpo técnico llega apercibido (cuatro amarillas en el ciclo) o sancionado al próximo partido y por qué (5.ª amarilla, doble amarilla, roja directa o la sanción del comité de competición, con sus partidos o, al cuerpo técnico, sus días de inhabilitación, y su motivo); las tarjetas de la temporada del cuerpo técnico; el aviso que recibe el jugador, su cuerpo técnico y su club.</td>
            <td data-label="Origen">Se calculan con las tarjetas de las actas (la oficial cerrada y, mientras no llega, la interna) y con las resoluciones que publica el comité de competición en la web de la federación.</td>
            <td data-label="Finalidad">Que el cuerpo técnico no convoque ni alinee a un sancionado, que la plantilla vea quién llega apercibido o sancionado al próximo partido y que el jugador, su cuerpo técnico y su club sepan cuántos partidos le han caído; del cuerpo técnico, mostrar sus tarjetas y si puede estar en el banquillo del próximo partido (apartado 6).</td>
            <td data-label="Base jurídica">Ejecución del contrato con el club e interés legítimo en cumplir las normas de la competición (art. 6.1.b y f).</td>
          </tr>
          <tr>
            <td data-label="Datos"><strong>Cambios de horario</strong>: por partido, cada propuesta de fecha y hora, los mensajes entre los dos clubes, las decisiones (aceptar, rechazar, retirar o anular) y quién hizo cada cosa (el club o el técnico, con su nombre y su función); con acuerdo, cuándo y a qué dirección de la federación se mandó o que un club lo presentó él.</td>
            <td data-label="Origen">La cuenta del club y los técnicos con licencia de los dos equipos del partido; que el calendario de la liga lo recoja, de la fuente pública indicada abajo.</td>
            <td data-label="Finalidad">Que los dos equipos acuerden otra fecha y hora para un partido y que, con acuerdo, se pida a la federación que lo cambie en el calendario. A la federación se le manda el partido, las dos fechas, quién lo propuso y quién lo aceptó (nombre y función o club, con la fecha) y los correos de las cuentas de los dos clubes para que pueda responderles; los mensajes entre los clubes nunca se le mandan.</td>
            <td data-label="Base jurídica">Ejecución del contrato con los clubes y su cuerpo técnico (art. 6.1.b) e interés legítimo de los dos clubes en tramitar el cambio ante la federación que organiza la competición (art. 6.1.f).</td>
          </tr>
          <tr>
            <td data-label="Datos"><strong>Datos deportivos de fuentes públicas</strong>: calendarios, resultados, clasificaciones, plantillas publicadas (nombre y posición), actas oficiales (alineaciones con el dorsal de cada partido, minutos, goles, tarjetas, árbitros y cuerpo técnico, también con las tarjetas que le enseña el árbitro), el árbitro designado para cada uno de los próximos partidos (de la página de la jornada de la federación) y sanciones del comité de competición a jugadores y al cuerpo técnico (nombre, equipo, motivo y partidos de suspensión o días de inhabilitación).</td>
            <td data-label="Origen">
              <span v-for="(source, index) in dataSources" :key="source.name">
                <a :href="source.url" target="_blank" rel="noopener">{{ source.name }}</a> ({{ source.what }})<span v-if="index < dataSources.length - 1">; </span>
              </span>
            </td>
            <td data-label="Finalidad">Mostrar la competición, el cuerpo técnico de cada equipo, los árbitros de cada categoría y el equipo arbitral de cada partido (también el designado antes de jugarse), localizar el acta oficial de cada partido y compararla con el acta interna, y saber qué jugadores y técnicos de cada equipo están sancionados.</td>
            <td data-label="Base jurídica">Interés legítimo (art. 6.1.f): son datos deportivos ya publicados por las propias entidades que organizan o informan de la competición, y su reutilización no afecta a la esfera privada de los deportistas más allá de esa publicación.</td>
          </tr>
          <tr>
            <td data-label="Datos"><strong>Notas a los árbitros</strong>: la nota de 0 a 10 o «no votado», el comentario, el partido y quién la puso (el club o el técnico, con su función).</td>
            <td data-label="Origen">El club y su cuerpo técnico.</td>
            <td data-label="Finalidad">La valoración pública del arbitraje por los equipos que lo han tenido.</td>
            <td data-label="Base jurídica">Interés legítimo (art. 6.1.f) y libertad de expresión, con los comentarios moderados (apartado 6).</td>
          </tr>
          <tr>
            <td data-label="Datos"><strong>Nota calculada</strong> de cada línea del acta.</td>
            <td data-label="Origen">Se calcula a partir de los datos del acta interna y del resultado.</td>
            <td data-label="Finalidad">Resumir el rendimiento en un partido (apartado 5).</td>
            <td data-label="Base jurídica">Interés legítimo (art. 6.1.f).</td>
          </tr>
          <tr>
            <td data-label="Datos"><strong>Vídeos de partidos y su análisis</strong>: imágenes y voces de las personas que aparecen; quién lo subió, cuándo y lo que ocupa (el archivo se guarda con el nombre del partido, los dos equipos y la fecha, y no con el nombre que tenía); del análisis, la posición de cada jugador en el campo, el color de su camiseta, su dorsal, una imagen de cada jugador de la propuesta (de los dos equipos) sacada del propio vídeo, las acciones propuestas con el segundo del vídeo en que pasó cada una y con qué versión del analizador se hizo.</td>
            <td data-label="Origen">El cuerpo técnico que lo sube; el análisis lo hace la plataforma. Antes de subirlo, tu navegador lee en tu equipo el formato, la imagen, la duración y lo que ocupa para decirte si es apto: el archivo no se envía hasta que pulsas «Subir vídeo».</td>
            <td data-label="Finalidad">Alojar el vídeo, mostrarlo a quien tiene acceso (también en el momento de cada acción propuesta), contarlo en el espacio de vídeo del club y proponer acciones para el acta interna, que el cuerpo técnico revisa antes de guardarlas; la imagen de cada jugador le sirve para saber quién es.</td>
            <td data-label="Base jurídica">Ejecución del contrato con quien lo sube; respecto de las personas que aparecen, el consentimiento o la base que haya obtenido el club. El análisis no usa reconocimiento facial: identifica a cada jugador por su dorsal y el acta oficial y, cuando no se le ve el número, por su aspecto en la imagen (la equipación y la figura), comparado solo con los momentos de ese mismo partido en los que sí se le leyó. Esa comparación se hace durante el análisis y no se guarda ni se usa para nada más.</td>
          </tr>
          <tr>
            <td data-label="Datos"><strong>Visualizaciones de los vídeos</strong>: qué cuentas han visto cada vídeo de partido, la primera y la última vez, cuántas veces y si lo vieron con un pase.</td>
            <td data-label="Origen">Automático, cuando alguien lleva unos segundos reproduciendo el vídeo dentro de la plataforma (abrirlo no cuenta).</td>
            <td data-label="Finalidad">Que todos los que pueden ver el vídeo sepan cuántas personas lo han visto, y que quien lo subió y el club del equipo sepan quién lo ha visto, cuándo y cuántas veces (apartado 7).</td>
            <td data-label="Base jurídica">Interés legítimo (art. 6.1.f) de quien comparte un vídeo privado y de su club en saber quién, de los que tienen acceso, lo ha visto. Solo se apunta lo que se ve dentro de la plataforma y no se usa para nada más.</td>
          </tr>
          <tr>
            <td data-label="Datos"><strong>Herramientas propias</strong> de las cuentas de jugador y de cuerpo técnico, con club o sin él: los equipos y los jugadores que sigue, con la nota que les pone; del cuerpo técnico, su biblioteca de ejercicios y sus sesiones planificadas (día, hora, lugar, ejercicios y notas); su licencia individual (la prueba, el plan y la renovación).</td>
            <td data-label="Origen">El propio usuario.</td>
            <td data-label="Finalidad">Mostrarle lo que sigue (los próximos partidos y los números públicos según las actas oficiales), darle sus herramientas de trabajo y gestionar su licencia individual. Seguir a alguien no le avisa ni le dice quién le sigue.</td>
            <td data-label="Base jurídica">Ejecución del contrato (art. 6.1.b); respecto del jugador seguido, interés legítimo de quien le sigue en anotar su rendimiento deportivo público (art. 6.1.f). La nota debe limitarse al juego.</td>
          </tr>
          <tr>
            <td data-label="Datos"><strong>Licencias y pases</strong>: importe, fecha y referencia del pago (de la licencia del club, con sus técnicos y sus ampliaciones del espacio de vídeo, o de la individual de un jugador o de un técnico); cuenta que canjea cada pase y, si se lo mandan a una cuenta concreta, a cuál y con qué nombre; del club, su saldo con los pases, cada cobro a su cuenta bancaria (importe, fecha, estado y referencia) y los cuatro últimos dígitos de esa cuenta. Los datos de la tarjeta, y los datos fiscales y el número de cuenta del club, los trata exclusivamente la pasarela de pago.</td>
            <td data-label="Origen">El club o el usuario que paga; el estado de la cuenta de cobro del club y de cada cobro, la pasarela de pago.</td>
            <td data-label="Finalidad">Prestar lo contratado, repartir el importe de los pases con el club y pagarle su parte, facturar y cumplir obligaciones fiscales.</td>
            <td data-label="Base jurídica">Ejecución del contrato y obligación legal (art. 6.1.b y c).</td>
          </tr>
          <tr>
            <td data-label="Datos"><strong>Taquilla de los partidos en casa</strong>: por partido, cuántas personas asistieron, cada tipo de entrada con su precio y las vendidas, y unas notas libres del club; de los partidos que añade el club (amistosos, copa, torneos...), el tipo, el rival o el nombre, el día, la hora y el campo; en la taquilla en directo, cada entrada apuntada con su hora y un identificador aleatorio del móvil que la apuntó (para distinguir las puertas y no contar nada dos veces), y el enlace de la puerta. No recoge quién compró, quién asistió ni quién cobra con el enlace.</td>
            <td data-label="Origen">El club y quien cobra en la puerta con el enlace que le da el club.</td>
            <td data-label="Finalidad">Que el club lleve, consulte y exporte la asistencia y la recaudación de sus partidos, también apuntándolas en directo desde uno o varios móviles.</td>
            <td data-label="Base jurídica">Ejecución del contrato con el club (art. 6.1.b).</td>
          </tr>
          <tr>
            <td data-label="Datos"><strong>Analítica propia</strong>: páginas vistas, búsquedas y botones pulsados, con un identificador aleatorio y sin la IP.</td>
            <td data-label="Origen">Tu navegador, solo si lo aceptas.</td>
            <td data-label="Finalidad">Saber qué partes de la web se usan para mejorarla.</td>
            <td data-label="Base jurídica">Consentimiento (art. 6.1.a), que puedes retirar en la política de cookies.</td>
          </tr>
          <tr>
            <td data-label="Datos"><strong>Notificaciones</strong> (solo si las activas): la suscripción de cada navegador a su servicio de notificaciones (una dirección de ese servicio y las claves para cifrarlas), el nombre del dispositivo (navegador y sistema, como «Chrome en Android»), cuándo se activaron y cuándo llegó la última, y los tipos de aviso que has silenciado.</td>
            <td data-label="Origen">Tu navegador, al activarlas con su permiso.</td>
            <td data-label="Finalidad">Mandarte como notificación, en los dispositivos que elijas, los avisos que te llegan a la campanita.</td>
            <td data-label="Base jurídica">Consentimiento (art. 6.1.a), que das al activarlas y retiras al desactivarlas.</td>
          </tr>
          <tr>
            <td data-label="Datos"><strong>Datos técnicos</strong>: dirección IP, navegador y páginas solicitadas, en los registros del servidor.</td>
            <td data-label="Origen">Automático al usar el servicio.</td>
            <td data-label="Finalidad">Seguridad, detección de abusos y resolución de incidencias.</td>
            <td data-label="Base jurídica">Interés legítimo (art. 6.1.f).</td>
          </tr>
        </tbody>
      </table>
      <p>
        La única categoría especial de datos que se trata son los de salud de las lesiones, con las garantías de este apartado y
        del 7. Las observaciones del acta, los motivos de las faltas y las notas de los jugadores a prueba deben limitarse al
        juego: no deben incluir datos de salud (para eso está la lesión) ni valoraciones ajenas al rendimiento deportivo.
      </p>
    </section>

    <section>
      <h2>4. Datos que no nos ha facilitado el interesado</h2>
      <p>
        Cuando tratamos datos de una persona que no los ha introducido ella misma (jugadores de una plantilla, jugadores a
        prueba, técnicos nombrados, personas que figuran en las actas oficiales o de las que una crónica cuenta que se
        lesionaron), la información que exige el artículo 14 del
        RGPD se proporciona mediante esta política. Dado el número de personas y que no disponemos de sus datos de contacto,
        informar individualmente supondría un esfuerzo desproporcionado; los clubes y el cuerpo técnico se comprometen a
        informar a sus jugadores de que usan Atilen. Cualquier persona puede ejercer en todo momento los derechos del
        apartado 10, en particular el de <strong>oposición</strong>, sin necesidad de tener cuenta.
      </p>
    </section>

    <section>
      <h2>5. La nota calculada</h2>
      <p>
        La nota de cada jugador en un partido no la pone ninguna persona: se calcula con una fórmula fija a partir de los
        datos del acta (minutos, goles, asistencias, tiros, pases, acciones defensivas, paradas, tarjetas y los goles
        encajados con él en el campo), de la posición del jugador y del resultado, en una escala de 3,0 a 10,0. Es una
        síntesis orientativa, no produce efectos jurídicos ni decisiones automatizadas en el sentido del artículo 22 del RGPD,
        y la fórmula se explica en la propia pantalla del acta. El jugador puede oponerse a su cálculo (apartado 10).
      </p>
    </section>

    <section>
      <h2>6. Sanciones y notas a los árbitros</h2>
      <ul>
        <li>Las <strong>sanciones de liga</strong> aplican la regla de la competición (la 5.ª amarilla, la 10.ª… y cada expulsión cuestan el siguiente partido de liga) a las tarjetas de las actas. Las de los jugadores (también quién llega apercibido) las ve la plantilla (su club, su cuerpo técnico y sus jugadores vinculados) y no se publican fuera de ella. Las del cuerpo técnico (sus tarjetas de la temporada y si llega apercibido o sancionado al próximo partido) se calculan solo con las actas oficiales cerradas y las resoluciones del comité, que ya son públicas, y salen en la ficha pública del equipo y en el perfil del técnico. No sustituyen a las resoluciones del comité de competición, que prevalecen.</li>
        <li>Las <strong>notas a los árbitros</strong> son públicas en la ficha de cada árbitro, con el nombre del club o del técnico que las puso. Los comentarios se filtran con una lista de palabras prohibidas y la administración retira los que no respetan las normas de uso. El árbitro puede oponerse a un comentario concreto (apartado 10).</li>
      </ul>
    </section>

    <section>
      <h2>7. Quién ve qué: privacidad por defecto</h2>
      <ul>
        <li>Cada plantilla es <strong>privada</strong>: sus actas internas, notas, estadísticas, vídeos, entrenamientos, asistencia, convocatorias y lesiones solo los ven su club, su cuerpo técnico vigente y los jugadores vinculados a ella, cada uno en lo que le corresponde.</li>
        <li>En cada <strong>entrenamiento</strong>, quién va, quién falta y por qué, y quién ha contestado, solo lo ven el club y el cuerpo técnico. Cada jugador ve su propia respuesta y, de sus compañeros, solo cuántos han contestado, cuántos van, cuántos están lesionados y cuántos vienen a prueba, sin nombres.</li>
        <li>Las cuentas <strong>sin club</strong> no ven nada interno de ninguna plantilla (actas internas, vídeos, entrenamientos, convocatorias ni lesiones) salvo con un pase; de lo que siguen, solo ven lo público. Las notas del seguimiento, la biblioteca de ejercicios y la planificación propias solo las ve quien las crea: ni el equipo o el jugador seguido, ni su club, ni el club en el que entre después.</li>
        <li>Las <strong>posibles lesiones</strong> de las crónicas solo las ven el club y el cuerpo técnico de la plantilla del jugador (el administrador de la plataforma, sin poder tocarlas); ni el jugador ni sus compañeros las ven mientras nadie las registra. Registrada (o enlazada con la lesión que el jugador ya tenía abierta), es una lesión más.</li>
        <li>Una lesión que dice <strong>dónde fue</strong> sale como registrada en los sucesos del acta de ese partido o, si fue en un entrenamiento, en esa sesión («Se lesionó aquí»), solo para quien puede ver esa lesión: el club, su cuerpo técnico y el propio jugador.</li>
        <li>Los <strong>datos de salud</strong> (el detalle de la lesión y sus documentos médicos) solo los ven el club, su cuerpo técnico y el propio jugador; sus compañeros solo ven que está lesionado. Los documentos médicos se guardan fuera de cualquier carpeta pública y solo se entregan, sin copias en caché, a quien puede abrirlos.</li>
        <li>El <strong>historial de lesiones</strong> de cada jugador reúne las de todas sus temporadas en el club (por su cuenta o, si no la tenía, por su nombre en el mismo equipo, solo cuando no hay duda de que es él) y nunca sale del club: lo ven el club, el cuerpo técnico de su plantilla actual y él mismo; los documentos médicos de otras temporadas, solo el club y el propio jugador. Si una lesión sigue abierta al empezar la temporada siguiente, pasa a su plantilla de esa temporada con la misma fecha del parte (con el mismo criterio para saber que es él), para que no salga disponible; sus documentos médicos se quedan donde se subieron y en la temporada anterior queda como historial.</li>
        <li>El club o su cuerpo técnico pueden dar a una persona concreta un <strong>pase de un partido</strong> (un código de un solo uso, gratuito o de pago) que le deja ver dentro de la plataforma el acta interna de ese equipo en ese partido o su vídeo. Con el acta ve, sin poder cambiar nada, la línea de cada jugador que está en ella (el dorsal del acta oficial, los minutos, las acciones, las tarjetas y la nota) y los datos del equipo, pero nunca las notas del cuerpo técnico, ni las de cada jugador ni las del partido. El pase queda ligado a la cuenta que lo canjea; el club y quien lo generó (también si después deja el cuerpo técnico de ese equipo) ven el nombre de esa cuenta y cuándo lo canjeó, nunca su correo.</li>
        <li>También pueden <strong>mandar el pase a una cuenta concreta</strong> de la plataforma, que eligen buscándola por su nombre. En ese buscador solo salen los clubes y los técnicos con perfil (los mismos que encuentra cualquier usuario en el buscador general), los jugadores de las plantillas que lleva quien lo manda y quien ya ha tratado con él por los pases (le pidió acceso, o canjeó o recibió uno de sus pases), con su nombre y sus equipos o cómo trató con él; nunca su correo ni su foto, y nunca quien ya ve lo interno de esa plantilla. La cuenta elegida recibe un aviso dentro de la plataforma y es la única que puede canjear ese pase; el club y quien lo mandó ven a qué cuenta lo mandaron. Lo que se escribe en ese buscador no se guarda en las estadísticas de uso.</li>
        <li>Si la plantilla se abre a solicitudes, cualquier usuario puede pedir ese pase al club, que decide si lo concede. Abrirla no hace visible nada por sí mismo. El club y su cuerpo técnico son responsables de a quién dan acceso y de informar a sus jugadores.</li>
        <li>La cuenta del club ve el <strong>espacio de vídeo</strong> de todos sus equipos: lo que ocupa cada vídeo, cuándo se subió y el nombre de quien lo subió, y las subidas en curso (de quién son y cuánto llevan); nunca el correo de nadie.</li>
        <li>Cada vídeo muestra a todos los que pueden verlo cuántas <strong>personas lo han visto</strong>. Quién lo ha visto (su nombre, si lo vio con un pase, la primera y la última vez y cuántas veces) solo lo ven quien lo subió, mientras siga en el cuerpo técnico de ese equipo, y el club del equipo; nunca el correo de nadie. Cuenta a cada persona una vez, cuando lleva unos segundos reproduciéndolo (abrirlo no basta), y volver a verlo suma una vez más pasada media hora desde la última; lo que ven quien lo subió y el club no cuenta.</li>
        <li>Son públicos, como lo son en sus fuentes, los calendarios, resultados, clasificaciones y actas oficiales; también el perfil de cada técnico con su cuenta (sus equipos y su balance, sacados de las actas oficiales), las notas a los árbitros y, de cada club, técnico o jugador con la cuenta verificada, que lo está y desde qué fecha (la insignia junto a su nombre).</li>
        <li>Las estadísticas comparativas «frente a la liga» y «En la liga» de un jugador usan, de forma agregada (medias, mejor cifra, percentiles y su puesto), las actas internas de su plantilla y las de las plantillas abiertas a solicitudes, y solo las ve quien puede ver la ficha de ese jugador. Para comparar uno a uno solo salen sus compañeros de plantilla y, de otras plantillas abiertas a solicitudes, los jugadores que han hecho público su perfil (con su nombre, su equipo y sus cifras de la temporada); los demás solo cuentan en las medias. Quien no quiera salir puede dejar su perfil como privado en cualquier momento.</li>
        <li>El personal de administración de Atilen puede consultar los datos en modo de solo lectura para dar soporte, garantizar la seguridad y atender requerimientos legales, con verificación en dos pasos y deber de confidencialidad. No puede abrir los documentos médicos. Puede ver los vídeos de partido con ese mismo fin (lo que ve no cuenta en las visualizaciones) y borrar los archivos de vídeo que ya no pertenecen a ningún vídeo, como los que quedan de uno eliminado.</li>
        <li>La <strong>taquilla</strong> de los partidos solo la ve la cuenta del club, que es la que la lleva; ni su cuerpo técnico ni sus jugadores. Con el <strong>enlace de la puerta</strong> que saca el club, quien lo tenga ve y lleva la taquilla de ese partido mientras el enlace vale, sin cuenta y sin ver nada más del club.</li>
        <li>La <strong>agenda del club</strong> junta, solo para la cuenta del club, los entrenamientos y partidos de todas sus plantillas con lo mismo que ya ve en cada una (convocatorias, quién viene y quién no puede jugar). No incluye la agenda propia de cada entrenador.</li>
        <li>Un jugador vinculado puede desvincularse de su ficha en cualquier momento desde su panel.</li>
      </ul>
    </section>

    <section>
      <h2>8. Menores de edad</h2>
      <ul>
        <li>Atilen está dirigido a equipos de categoría absoluta y no admite cuentas de menores de edad: al darse de alta, cada usuario confirma que es mayor de edad.</li>
        <li>Si en una plantilla figura excepcionalmente un menor, el club debe contar con la autorización de sus padres o tutores para tratar sus datos en la plataforma y, si aparece en un vídeo, para la grabación y su difusión en ella.</li>
        <li>En las actas oficiales, la federación publica a los menores solo con su nombre de pila; Atilen mantiene esa presentación.</li>
      </ul>
    </section>

    <section>
      <h2>9. Destinatarios, encargados y transferencias</h2>
      <p>No vendemos ni cedemos datos personales a terceros. Acceden a ellos, como encargados del tratamiento y con contrato conforme al artículo 28 del RGPD:</p>
      <ul>
        <li><strong>Alojamiento</strong>: {{ legalEntity.hosting }}.</li>
        <li><strong>Almacenamiento de los vídeos de partido</strong>: {{ legalEntity.videoStorage }}. Guarda los archivos y los sirve directamente al reproductor de quien tiene acceso, con enlaces firmados que caducan; no los analiza ni los usa para nada más.</li>
        <li><strong>Pagos</strong>: {{ legalEntity.payments }}, que trata los datos de pago, y los datos fiscales y bancarios con los que cada club da de alta su cuenta de cobro, como responsable propio conforme a su política.</li>
        <li><strong>Correo electrónico</strong>: {{ legalEntity.mailer }}, que recibe tu dirección de correo y cada mensaje que te mandamos sobre tu cuenta solo para entregarlo, y guarda los que nos escribes a nuestras direcciones de contacto.</li>
      </ul>
      <p>
        Cuando los dos clubes de un partido acuerdan un cambio de horario, la plataforma manda el acuerdo, en su nombre, a la
        federación que organiza la competición (al correo que tenga configurado su ámbito), que lo trata como responsable
        propio para gestionar el calendario. Lleva el partido, la fecha que tenía y la acordada, quién lo propuso y quién lo
        aceptó y los correos de las cuentas de los dos clubes, a los que van sus respuestas y una copia del envío. Los mensajes
        que se han escrito los clubes no se mandan.
      </p>
      <p>
        El análisis de los vídeos se hace en nuestros propios equipos o en los del proveedor de alojamiento, sin enviar las
        imágenes a otros terceros. Podemos comunicar datos a autoridades públicas cuando una norma lo exija. Salvo lo que se
        explica a continuación sobre las notificaciones, no realizamos transferencias internacionales fuera del Espacio
        Económico Europeo; si un proveedor lo requiriese, se harían con las garantías del capítulo V del RGPD (decisión de
        adecuación o cláusulas contractuales tipo).
      </p>
      <p>
        Si activas las notificaciones, cada aviso viaja cifrado por el servicio de notificaciones de tu navegador (Google,
        Mozilla, Apple o Microsoft, según el navegador), que lo entrega a tu dispositivo sin poder leer su contenido: solo ve
        la dirección de tu suscripción, el tamaño del mensaje y cuándo sale. Ese servicio lo elige el fabricante de tu
        navegador, no Atilen, y puede estar fuera del Espacio Económico Europeo, con las garantías del capítulo V del
        RGPD que aplique cada uno (como el Marco de Privacidad de Datos UE-EE. UU.).
      </p>
    </section>

    <section>
      <h2>10. Tus derechos</h2>
      <p>
        Puedes ejercer los derechos de <strong>acceso, rectificación, supresión, oposición, limitación del tratamiento y
        portabilidad</strong>, y retirar un consentimiento prestado, escribiendo a
        <MailLink :email="legalEntity.privacyEmail" /> con una copia de un documento que acredite tu
        identidad. Respondemos en el plazo de un mes. También puedes reclamar ante la Agencia Española de Protección de
        Datos (<a href="https://www.aepd.es" target="_blank" rel="noopener">www.aepd.es</a>).
      </p>
      <p>
        Si te opones al tratamiento de tus datos como jugador, dejaremos de calcular tu nota y de mostrar tus estadísticas a
        terceros, salvo los datos que sigan publicados por las fuentes oficiales de la competición. Si retiras el
        consentimiento para tus datos de salud, se borran el detalle de tus lesiones y sus documentos médicos.
      </p>
    </section>

    <section>
      <h2>11. Conservación</h2>
      <ul>
        <li>Datos de la cuenta: mientras esté activa y, tras su baja, bloqueados durante los plazos de prescripción legales (hasta 5 años) y después eliminados.</li>
        <li>Correos de la cuenta: no guardamos su contenido, ni el enlace para poner una contraseña nueva (caduca a la hora y vale una sola vez) ni el de verificar la cuenta (caduca a los 7 días); de la verificación solo guardamos desde cuándo está verificada, mientras exista la cuenta. Los registros técnicos solo anotan que salió cada correo, con la dirección a medias.</li>
        <li>Actas internas, notas, estadísticas, entrenamientos, asistencia y convocatorias: mientras exista la plantilla; el cuerpo técnico puede corregir o eliminar lo anotado. Lo de un jugador que causa baja se conserva como historial de la plantilla (en el grupo «De baja»), sin que se le pueda anotar nada nuevo salvo que se le reincorpore.</li>
        <li>Lesiones y documentos médicos: mientras exista la plantilla de cada temporada (de ahí sale el historial de lesiones de cada jugador), hasta que el cuerpo técnico los borre o hasta que el jugador retire su consentimiento. Borrar una lesión borra sus documentos; si tenía una recaída, esa se queda como una lesión más, y si había pasado a la temporada siguiente, la de allí se queda.</li>
        <li>Posibles lesiones de las crónicas: la frase y el enlace que se leen de la crónica se borran a los 60 días; la posible lesión que nadie registra, también a los 60 días (antes, si la crónica deja de contarlo), y la registrada se queda con su lesión mientras esta exista (si se borra la lesión, o si la lesión pasa a decir que fue en otro sitio, queda descartada y se borra con las demás).</li>
        <li>Vídeos y su análisis: hasta que los elimine quien los subió o se cierre la plantilla. Las visualizaciones de cada vídeo y las imágenes de los jugadores de su análisis se borran con él. El ordenador que hace el análisis guarda la copia del vídeo con la que trabaja y lo que saca de ella (como las posiciones y las imágenes de los jugadores) hasta que el vídeo se borra: lo comprueba al ponerse en marcha y cada hora, y entonces lo borra todo.</li>
        <li>Notas a los árbitros: mientras la temporada esté disponible en la plataforma.</li>
        <li>Seguimientos con sus notas, biblioteca de ejercicios y sesiones planificadas propias: mientras exista la cuenta, también con la licencia individual caducada (para cuando la renueve o entre en un club); quien los crea los cambia o los borra cuando quiera, y se borran con la cuenta. Si su club retira de la plantilla publicada a un jugador seguido, deja de mostrarse y solo queda la nota de quien le sigue, hasta que la borre o deje de seguirle.</li>
        <li>Taquilla de los partidos: mientras exista la cuenta del club (también con la licencia caducada, para cuando la renueve), que la corrige o la borra cuando quiera; un partido añadido por el club, igual, y al borrarlo se borra con su taquilla. Las entradas apuntadas en directo, cada una con su hora y su móvil, se quedan hasta que el club corrige las cifras a mano (entonces se suman a ellas y se borran) o borra la taquilla. El enlace de la puerta deja de valer al acabar el día siguiente al del partido, o antes si el club lo quita. Lo que el navegador guarda mientras no hay cobertura se borra en cuanto llega al servidor.</li>
        <li>Cambios de horario: con su conversación, mientras exista el partido en la plataforma; los avisos que generan, como el resto de avisos de la campanita. La copia que recibe la federación la conserva ella según su propia política.</li>
        <li>Datos de compras, y los movimientos del saldo de cada club con sus cobros: los exigidos por la normativa fiscal y contable (en general, 4 a 6 años).</li>
        <li>Datos deportivos de fuentes públicas: mientras se mantengan publicados y la temporada esté disponible en la plataforma.</li>
        <li>Notificaciones: la suscripción de cada dispositivo, hasta que las desactives, lo quites en tus ajustes o salgas de tu cuenta en ese navegador (también se borra cuando su servicio dice que ya no existe o tras cinco envíos fallidos seguidos); los tipos silenciados, mientras exista la cuenta. Las notificaciones en sí no se guardan: son los avisos de la campanita.</li>
        <li>Analítica propia: 13 meses. Registros técnicos del servidor: 12 meses.</li>
      </ul>
    </section>

    <section>
      <h2>12. Seguridad</h2>
      <p>
        Las contraseñas se guardan con funciones de resumen irreversibles y se exige una contraseña robusta; la comunicación
        va cifrada (HTTPS); el acceso a los datos de cada plantilla está limitado por su visibilidad y por los nombramientos
        vigentes del club; los vídeos se sirven con tickets de corta duración y, cuando se guardan en el almacenamiento de
        vídeos, con enlaces firmados que caducan en pocas horas; los documentos médicos no se sirven nunca en
        abierto, y el acceso de administración exige verificación en dos pasos. El enlace para poner una contraseña nueva solo
        llega al correo de la cuenta, caduca a la hora, vale una sola vez y, al usarlo, cierra todas las sesiones abiertas;
        pedirlo responde lo mismo exista o no la cuenta y tiene un límite de peticiones. El enlace para verificar la cuenta
        también solo llega a su correo, caduca a los 7 días y deja de valer si cambia la contraseña. Mantenemos copias de seguridad y registros de
        acceso. Si se produjera una brecha de seguridad con riesgo para los interesados, la notificaríamos a la autoridad de
        control y, cuando proceda, a los afectados en los plazos legales.
      </p>
      <p>
        Las notificaciones salen cifradas con las claves que crea tu navegador, solo a los servicios de notificaciones de los
        navegadores conocidos, y un navegador recibe las de una sola cuenta: la última que las activó en él (al salir de la
        cuenta se desactivan). Como se ven en la pantalla de bloqueo, la de una posible lesión llega sin el nombre del jugador
        y la de una falta a un entrenamiento, sin el motivo; el detalle está en la web.
      </p>
    </section>

    <section>
      <h2>13. Cookies y almacenamiento local</h2>
      <p>
        Atilen no utiliza cookies de publicidad ni de terceros. Guarda en el almacenamiento de tu navegador lo necesario
        para funcionar (tu sesión, que haya una sola por navegador, tu elección sobre las cookies y la subida de un vídeo que
        se ha cortado), una cookie necesaria que renueva tu sesión sin volver a escribir la contraseña (solo la lee nuestro
        servidor, no el código de la web, y cambia en cada renovación; de cada sesión guardamos en el servidor una huella
        irreversible de esa cookie, nunca la cookie, cuándo se abrió, cuándo se usó por última vez y cuándo caduca, sin tu IP
        ni tu dispositivo, y se borra pasada una semana desde que se cierra o caduca), el pequeño programa de la web que el
        navegador deja instalado (el <em>service worker</em>, que permite instalarla como una app, enseña una página propia
        cuando no hay conexión y recibe las notificaciones; solo guarda esa página), la suscripción a las notificaciones si las
        activas y las preferencias que tú eliges (tema, temporada, vistas del calendario y de la asistencia, listas
        agrupadas por posición y búsquedas recientes), que están exentas de consentimiento. Con tu permiso, y solo entonces,
        mide de forma anónima qué páginas, búsquedas y botones se usan (analítica propia): esos datos se guardan en nuestros
        servidores con un identificador aleatorio, sin tu IP, no se comparten con nadie y se borran a los 13 meses. Guardamos
        también tu elección (qué aceptaste y cuándo) para poder demostrarla. Qué guarda cada dato, cuánto dura y cómo cambiar
        tu elección está en la <RouterLink to="/cookies" class="text-accent-400 hover:underline">política de cookies</RouterLink>.
      </p>
    </section>

    <section>
      <h2>14. Fuentes de terceros</h2>
      <p>
        Los datos deportivos se obtienen de las fuentes citadas en el apartado 3, a las que se atribuyen y enlazan en la
        propia plataforma. Atilen cuenta con los servicios de FútbolAsturiano, diario independiente digital del fútbol
        asturiano (futbolasturiano.es), que autoriza el uso de sus calendarios, resultados, clasificaciones, plantillas
        publicadas y escudos de los equipos. De sus crónicas de los partidos solo se lee si cuentan que un jugador se
        lesionó, para avisar a su club (apartado 3): se guarda la frase que lo cuenta, con el enlace a la crónica, nunca la
        crónica entera. De esa frase se propone el tipo de lesión y dónde fue en el cuerpo, sin guardarlo aparte: lo confirma
        o lo corrige quien la registra. Atilen no es un servicio oficial de la Real Federación de Fútbol del
        Principado de Asturias y no garantiza la exactitud de los datos que estas fuentes publican. Si detectas un error, el
        acta oficial enlazada prevalece.
      </p>
    </section>

    <section>
      <h2>15. Cambios en esta política</h2>
      <p>
        Publicaremos aquí cualquier cambio y, si es relevante, lo comunicaremos a los usuarios registrados. La fecha de la
        última versión figura al pie.
      </p>
    </section>
  </LegalPage>
</template>
