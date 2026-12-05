<script setup lang="ts">
import { ref } from 'vue';
import Modal from '@/components/ui/Modal.vue';

// Todo lo que hace Atilen, de lo que se ve sin cuenta a lo de cada tipo de cuenta. Es el escaparate de la app:
// se abre desde «Qué incluye», en «Darme de alta», y cada función nueva tiene aquí su línea.
const open = ref(false);

const sections: { icon: string; title: string; items: string[] }[] = [
  {
    icon: 'globe',
    title: 'Sin cuenta',
    items: [
      'Las 10 ligas, de 1ª RFEF a 3ª AsturFútbol: jornadas, clasificación y actas oficiales, con los titulares y los suplentes bien separados.',
      'El previsor: cómo puede acabar cada liga.',
      'Equipos y árbitros por ámbito (Nacional, Asturias y las comunidades que vayan llegando) y por liga o categoría, con buscador.',
      'Los clubes verificados, con su insignia azul junto al nombre (en Equipos, en la ficha de cada equipo y en el buscador): el club ha confirmado su cuenta desde su correo, está dentro de Atilen y la insignia dice desde cuándo.',
      'Cada equipo con su plantilla y su cuerpo técnico (entrenadores, ayudantes, fisios y delegados), con sus tarjetas y quién llega apercibido o sancionado al próximo partido.',
      'Los árbitros de cada categoría, como principales o asistentes.',
      'En cada acta, el equipo arbitral que pitó el partido; en los próximos partidos, el árbitro que ha designado la federación en cuanto lo publica.',
      'Si el árbitro aún no ha cerrado el acta de un partido, se ve: «Acta sin cerrar por el árbitro» en el partido, en la jornada y en los resultados de cada equipo, con cuándo se miró por última vez; la marca se quita sola en cuanto la cierra.',
    ],
  },
  {
    icon: 'magnifying-glass',
    title: 'Con cualquier cuenta',
    items: [
      'El buscador (también con Ctrl+F) y la ficha de cada jugador con sus actas oficiales.',
      'El perfil de cada técnico: sus equipos, su balance, la posición de cada equipo que ha tenido y sus tarjetas de la temporada.',
      'La insignia de verificado también en jugadores y técnicos (en el buscador, las fichas, la plantilla y el cuerpo técnico de cada equipo): han confirmado su cuenta desde su correo y están dentro de Atilen, con desde cuándo.',
      'Tu cuenta verificada: al darte de alta te llega un correo y, al aceptarlo, tu nombre sale con la insignia y desde cuándo; si no te llegó, lo pides otra vez desde el aviso de arriba o desde tus ajustes.',
      'Con el pase de un partido, su acta interna entera, como la ve el cuerpo técnico pero sin poder cambiarla ni leer sus notas: cada jugador con todas sus casillas, ordenable y agrupable por posición, y los datos del equipo; y el vídeo, si el pase lo incluye.',
      '«Mis pases», todo en una página: los que has canjeado, los que tienes por canjear (los de tus solicitudes aprobadas y los que te manda un club o un técnico, con un aviso en la campanita y hasta cuándo vale cada uno) y en qué quedó cada solicitud.',
      'Tu sesión se renueva sola mientras usas la web, sin cortarte a mitad de nada; con «Mantener la sesión iniciada» sigue abierta 30 días aunque cierres el navegador, sin marcarlo se cierra con él, y «Salir» la cierra de verdad, también en el servidor.',
      '¿Has olvidado tu contraseña? Te mandamos a tu correo un enlace para poner otra (vale una hora y una sola vez) y, al ponerla, se cierran todas tus sesiones. Cada cambio de contraseña te llega avisado al correo.',
      'Los avisos de la campanita, también como notificaciones en el móvil y en el escritorio aunque tengas la web cerrada (convocatorias, entrenamientos, sanciones, pases…), eligiendo qué tipos te llegan y en qué dispositivos; y la web, instalable como una app. En iPhone y iPad llegan con la app añadida a la pantalla de inicio (iOS 16.4 o posterior).',
    ],
  },
  {
    icon: 'shield-halved',
    title: 'Clubes',
    items: [
      'Todo lo de tus plantillas a la vista: agenda, partidos, entrenamientos, convocatorias, actas internas, lesiones y vídeos. Lo lleva tu cuerpo técnico; tú lo consultas.',
      'Quién ha visto cada vídeo de tus equipos, cuándo y cuántas veces (lo que ve el club no cuenta); los demás que pueden verlo solo ven cuántas personas.',
      'La agenda de todo el club: los entrenamientos y partidos de todos tus equipos en un solo calendario, cada uno con el escudo de su equipo (el filial, con su letra), y lo próximo de todos de un vistazo. En su pestaña «Asistencia», la de cada equipo a los entrenamientos.',
      'La taquilla de tus partidos en casa, en directo desde el móvil: eliges el de hoy en el calendario de la temporada, inicias la recaudación y apuntas a cada uno que entra con un toque (por tipo de entrada o sin entrada), con las personas y lo recaudado siempre a la vista; si se va la cobertura, no se pierde nada.',
      'Los partidos que no trae la liga también tienen taquilla: añades un amistoso, uno de copa o un torneo (contra quién o cómo se llama, el día y la hora) y lo cambias o lo borras cuando quieras.',
      'Un enlace o un QR para quien cobra en la puerta, sin cuenta: solo ve la taquilla de ese partido, pueden usarlo dos puertas a la vez y se suma todo; vale hasta el día siguiente y lo quitas cuando quieras.',
      'Lo de cada partido apuntado: cuánta gente vino y cada tipo de entrada con su precio y las vendidas; si cobraste en papel, lo metes después a mano.',
      'El resumen de la taquilla: lo que va de temporada en personas, entradas vendidas y recaudación, de media por partido o en total; eliges un partido y salen solo sus cifras, junto a la media de la temporada.',
      'La taquilla en un archivo para tu hoja de cálculo cuando quieras: un partido, los que marques o toda la temporada, con cada tipo de entrada y los totales.',
      'Cambios de horario con el rival: propones otra fecha y hora para un partido, el otro club la acepta, propone otra o la rechaza, y os escribís en la misma conversación; con acuerdo, la app se lo manda a la federación (o lo descargas en PDF para presentarlo) y el partido cambia cuando lo publica el calendario de la liga.',
      'Tus equipos y su cuerpo técnico, temporada a temporada.',
      'La insignia de club verificado junto a tu nombre y al de tus equipos, desde el día en que aceptas el correo que te llega al darte de alta.',
      'La licencia del club.',
      'El espacio de vídeo de todo el club, que va con la licencia (50 GB incluidos, también en la prueba): lo ocupado y lo libre, lo que ocupa cada equipo y cada partido, las subidas en curso y una comprobación con el almacén; te avisamos en la campanita cuando pasa del 80 % y del 95 % o un vídeo no cabe, lo amplías por bloques desde la licencia (se paga con ella) y nunca baja de lo que ocupan tus vídeos.',
      'Los pases de partido: abres el acta interna y el vídeo a quien tú decidas, gratis o, con la cuenta de cobro del club activa, con precio.',
      'Mandar un pase directamente a una cuenta de la app (un club, un técnico o un jugador), buscándola por su nombre: le llega un aviso, lo tiene en «Mis pases» y solo puede canjearlo ella.',
      'Todos los pases de tus equipos en una lista (los del club y los de tu cuerpo técnico): quién dio cada uno, si lo han canjeado, quién y cuándo; y generar uno eligiendo la plantilla y el partido, sin entrar en el acta.',
      'El saldo de lo que ganáis con los pases, con el botón «Cobrar» para pasarlo a la cuenta bancaria del club y cada venta y cada cobro apuntados.',
    ],
  },
  {
    icon: 'user',
    title: 'Jugadores',
    items: [
      'Tus cifras y los dorsales que has llevado, con los partidos que llevas frente a los de tu equipo.',
      'Tus estadísticas y tu comparador, contigo delante: en qué puesto quedas en la plantilla y frente a quien elijas.',
      'Tu resumen en cualquier puesto: en la cabecera eliges portero, defensa, centrocampista o delantero y ves tus cifras con el dato de ese puesto.',
      '«En la liga»: tus cifras frente a las de los de tu puesto en toda la liga (de tu plantilla y de las abiertas a solicitudes), cada una con tu puesto («2.º de 14»), la media y el mejor, en un radar; y uno a uno con tus compañeros y con quien de otro equipo tenga el perfil público.',
      'En la página de cada partido, el acta interna de tu equipo entera, con tu línea resaltada y, si el técnico te dejó una nota, la tuya.',
      'Tu «Agenda», arriba: los entrenamientos y partidos de tu equipo en un calendario (mes, semana, día o lista), con lo próximo al lado; abres un entrenamiento para ver sus ejercicios y contestar si vas o si no podrás ir (con tu motivo, que solo ve tu cuerpo técnico), con un resumen de cuántos han contestado, cuántos van, cuántos están lesionados y cuántos vienen a prueba, o un partido para ver y firmar su convocatoria. Y tu asistencia, en tu panel.',
      'Tus lesiones: los días de baja que llevas desde el parte (aunque venga de la temporada anterior), qué te pasó y en qué parte del cuerpo (con el lado y el grado), dónde te lesionaste (el partido o el entrenamiento) y tu historial de lesiones superadas.',
      'Tus convocatorias, con el campo en el mapa y quién ha firmado al momento; si estás sancionado o apercibido (4 amarillas), te lo dicen, también en tu panel.',
      'Un aviso en cuanto el comité de competición te pone partidos de suspensión, con los que te pierdes.',
      'Tus avisos y tu perfil, aparte de tus números: tu foto, quién ve tus actas, tus ajustes y desvincularte de la plantilla.',
      'Tu foto de ficha como en los profesionales: el fondo se quita solo y tú la colocas con el ratón o el dedo, la giras, eliges con quién sales y retocas el recorte con un pincel o un lazo, todo en tu dispositivo (el cuerpo técnico tiene el mismo editor para la suya).',
      '«Seguimiento»: pulsas «Seguir» en la ficha de un equipo o de un jugador y lo tienes a mano con sus próximos partidos, sus números según las actas oficiales y tu nota, que solo ves tú.',
      'Sin club, por tu cuenta: te das de alta sin código, con un mes gratis y después tu licencia de jugador; sigues a quien quieras y pides pases como cualquiera, sin ver nada interno de ningún club. Cuando tu club te da el código de tu ficha, tus números llegan solos y te cubre su licencia.',
    ],
  },
  {
    icon: 'user-group',
    title: 'Cuerpo técnico',
    items: [
      'Actas internas con minutos, goles, tarjetas y una nota justa: cada uno carga solo los goles encajados con él en el campo.',
      'Con el acta oficial cerrada, el acta interna llega precargada con lo de la federación (quién jugó, los titulares, los minutos, los goles y las tarjetas) y tú pones el resto; con líneas ya apuntadas, «Completar con el acta oficial» trae lo que falte y te avisa de quien sale en la oficial sin ficha. Mientras el árbitro no la cierra, el acta interna te lo dice y espera.',
      'Vídeo con su análisis en directo (y pausa): reconoce a cada jugador por su dorsal (al portero, solo si todo cuadra: junto a la portería que defiende en cada parte, con su equipación de portero y un dorsal del acta) y saca faltas y fueras de juego; los minutos, del acta oficial.',
      'Del vídeo, solo las acciones que se ven: pases con el balón golpeado, pérdidas y recuperaciones con el balón controlado, y del portero, paradas y saques desde su área (nunca pases ni pérdidas).',
      'En el análisis manda el balón: se le busca también entre fotograma y fotograma, su recorrido sigue a la cámara y la calidad se mide sobre el tiempo en juego; a quien no se le ve el dorsal se le reconoce por su aspecto, solo si en ese mismo partido se comprueba que acierta.',
      'Cada vídeo, con el nombre del partido (los dos equipos y la fecha) en cuanto se sube; lo que ocupa lo ven quien lo subió y el club.',
      'Reproductor con botones para retroceder y avanzar 10 segundos, y doble clic o dos toques a cada lado de la imagen para saltar, también a pantalla completa.',
      'Solo se comprime lo que de verdad se aligera: un vídeo que ya viene comprimido se queda como está, sin perder calidad, y se analiza enseguida; mientras se comprime, ves en qué fase va y cuánto le queda.',
      'Antes de subir un vídeo te decimos si es apto: formato, imagen, duración, lo que ocupa y si cabe en el espacio del club, cada requisito con lo que tiene tu archivo. La subida reserva su sitio y sigue en un panel flotante mientras usas la app, con pausa y cancelar.',
      'Cuántas personas han visto cada vídeo, con su contador como en las plataformas de vídeo; en los que subes tú, también quién lo ha visto, cuándo y cuántas veces (lo que ves tú no cuenta).',
      'Cada análisis dice con qué versión del analizador (Ojeador) se hizo, también en los datos del equipo que se vuelcan de él.',
      'Cada acción del análisis, a un clic de verla en el vídeo: los pases, las recuperaciones, las pérdidas, los tiros, los goles, las faltas, los córners y los saques de cada jugador y de los dos equipos, en el segundo en que pasaron, de una en una o seguidas.',
      'Estadísticas y comparador, con el dato de cada puesto (paradas, despejes, pases, tiros) y el resumen de cada jugador como si jugase en otro, el partido a partido y tablas ordenables.',
      'Los datos del equipo en la temporada (posesión, córners, tiros, faltas, balón parado…) frente a la media de vuestros rivales o frente a uno que elijas: la media contra él, la ida o la vuelta.',
      '«En la liga», cada jugador frente a los de su puesto (o el que elijas) en toda la liga: sus cifras por 90 minutos con su puesto, la media y el mejor, un radar y, uno a uno, sus compañeros y quien de otro equipo tenga el perfil público.',
      'La plantilla con fichas, fotos y jugadores a prueba que pasan a ficha desde «Añadir jugador», con lo que se les anotó a prueba; todas las listas de jugadores, agrupables por posición.',
      'Los jugadores que causan baja pasan al grupo «De baja» con su historial, sin contar para nada más, y se pueden reincorporar.',
      'Lesionados con un contador real de días de baja desde el parte y lo que falta para la vuelta prevista; no entrenan ni van convocados (y se dice por qué) y salen marcados en la tabla de la temporada (sus compañeros solo ven que está lesionado).',
      'En cada ficha, las lesiones superadas, también de otras temporadas del club: del parte al alta, los días reales frente a los previstos, las recaídas y sus radiografías e informes.',
      'Al empezar la temporada, quien sigue lesionado llega a la plantilla nueva con su lesión: no sale disponible y el contador sigue desde el parte.',
      'Posibles lesiones de las crónicas: si la de un partido cuenta que uno de los tuyos se lesionó, te avisa y la registras con un clic (ya rellena), la enlazas con la lesión que ya tiene abierta o la descartas; la registrada sale en los sucesos del acta marcada como «Registrada».',
      'Cada lesión dice dónde fue, el partido o el entrenamiento, con su día: el acta de ese partido la enseña como registrada y la sesión, «Se lesionó aquí» (ese día cuenta como que vino); desde la propia sesión apuntas quién se lesionó.',
      'Lesiones con el detalle de un parte médico: cada tipo pregunta lo suyo (qué músculo en una contractura o una rotura fibrilar, qué hueso en una fractura, qué rodilla y qué ligamento en un cruzado, qué tendón en una tendinitis), el lado, el grado (I, II o III) y si fue con contacto, sin contacto o por sobrecarga; si viene de la crónica, ya propone el sitio y el lado.',
      'Entrenamientos en un calendario por mes, semana, día o lista, con ejercicios por líneas (porteros, defensas, centrocampistas o delanteros) y la duración sumada sola.',
      'Partidos jugados en el calendario en verde, amarillo o rojo según el resultado, con el marcador.',
      'Asistencia resumida, ampliada, por semana o por día, agrupada por posición, con un filtro de quién faltó (avisando o sin avisar), el motivo de cada falta y un buscador que lista las coincidencias y abre la ficha de cada jugador.',
      'Convocatorias por posición, en la pestaña «Convocatoria» de cada partido, con repaso, el visto y la firma de cada jugador al momento, sin recargar, y la cita en el campo con su mapa; el acta interna sale ya con los convocados.',
      'El acta interna con el dorsal del acta oficial, que no se cambia a mano, y la línea de cada jugador siempre dentro de la pantalla: si no cabe en una fila, sus casillas se recolocan.',
      'El acta interna se ordena por cualquier columna, también mientras la rellenas (ninguna fila salta al escribir), y «¿De dónde sale la nota?» cuenta con palabras sencillas cómo se calcula la de cada jugador.',
      'Enviada la convocatoria, la lista queda fija (se modifica a propósito) y se filtra al momento: quién la ha visto, quién ha respondido y a quién le falta firmar.',
      'La convocatoria del próximo partido te avisa mientras no la envías (en la lista de partidos, la agenda, el calendario y la página del partido, y en la campanita el día antes), y la de un partido ya empezado queda cerrada con candado: se ve tal como se envió, sin nada que cambiar ni firmar.',
      'El número de convocados, fijo o el que digas en cada partido: no deja pasarse y avisa si faltan por convocar.',
      'El cambio de horario de un partido, en su pestaña: propones otra fecha y hora al rival (también con el partido aplazado), negociáis con propuestas y mensajes, te avisamos en la campanita y en el móvil cuando te toca contestar, y con acuerdo se manda a la federación.',
      'Sanciones de liga: la 5.ª amarilla y cada expulsión dejan al jugador sin el siguiente partido, sin poder convocarle ni ponerle en el acta; la agenda dice quién no está disponible.',
      'Apercibidos y sancionados para el próximo partido, marcados en la tabla de la temporada (junto a quién está lesionado), en cada ficha y en la convocatoria, con un aviso de los apercibidos mientras convocas; en esa tabla, cuántas amarillas cuentan para el ciclo y por qué (las dos de una doble amarilla no cuentan); también el cuerpo técnico, con sus tarjetas de la temporada.',
      'Las sanciones del comité de competición en cuanto se publican: los partidos que caen de verdad y un aviso a ti, al club y al jugador.',
      'Previas con solo lo jugado antes del partido y los precedentes de otras temporadas.',
      'Tu nota a quien pita, definitiva tras confirmarla dos veces.',
      'Los pases que das, desde «Mis pases»: generas uno eligiendo la plantilla y el partido, sin entrar en el acta interna, se lo mandas si quieres a una cuenta de la app (solo ella podrá canjearlo) y ves si lo han canjeado, quién y cuándo.',
      'Tu «Agenda», tengas equipo o no, y una sola para todo: un calendario con tus sesiones y, con plantilla, sus partidos y entrenamientos (cada cosa de su color), con lo próximo al lado. Desde ella preparas una sesión tuya o un entrenamiento, lo abres para pasar lista (con el doble check de quién ha contestado y el resumen de cuántos van) y, con varias plantillas, las ves todas juntas o una, con su biblioteca y sus jugadores a prueba. En sus pestañas, la asistencia de cada plantilla a los entrenamientos, tu biblioteca de ejercicios y el seguimiento de equipos y jugadores con tus notas. Además, la previa de cualquier partido. Con plantilla, copias tus ejercicios a su biblioteca (o te traes los suyos) con un clic.',
      'Sin club, por tu cuenta: te das de alta sin código, con un mes gratis y después tu licencia de entrenador, y trabajas con tus herramientas sin ver nada interno de ningún club. Cuando un club te nombra, canjeas su código y tu agenda y tu biblioteca siguen contigo.',
    ],
  },
];
</script>

<template>
  <button
    type="button"
    class="group inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-brand-400/60 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
    title="Qué puedes hacer en Atilen, sin cuenta y con cada tipo de cuenta"
    aria-haspopup="dialog"
    @click="open = true"
  >
    <Icon icon="circle-info" class="h-3.5 w-3.5 text-brand-500" />Qué incluye
  </button>

  <Modal :open="open" title="Qué puedes hacer en Atilen" size="xl" @close="open = false">
    <template #header>
      <div class="flex min-w-0 items-center gap-3">
        <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-500/10 text-brand-500"><Icon icon="circle-info" class="h-4 w-4" /></span>
        <div class="min-w-0">
          <h2 class="text-lg font-bold leading-tight text-slate-900">Qué puedes hacer en Atilen</h2>
          <p class="text-xs text-slate-500">Lo que ves sin cuenta y lo que suma cada una: club, cuerpo técnico o jugador.</p>
        </div>
      </div>
    </template>

    <!-- En dos columnas desde tablet, cada bloque entero: lo general, clubes y jugadores a un lado; el cuerpo técnico, que
         es lo más largo, al otro. -->
    <div class="gap-8 sm:columns-2">
      <section v-for="s in sections" :key="s.title" class="mb-5 break-inside-avoid">
        <h3 class="mb-2 flex items-center gap-2 font-display text-2xs font-semibold uppercase tracking-[0.14em] text-slate-500">
          <span class="grid h-6 w-6 place-items-center rounded-md bg-surface-2 text-slate-600"><Icon :icon="s.icon" class="h-3 w-3" /></span>
          {{ s.title }}
        </h3>
        <ul class="space-y-1.5">
          <li v-for="item in s.items" :key="item" class="flex gap-2.5 text-sm text-slate-700">
            <Icon icon="check" class="mt-1 h-3 w-3 shrink-0 text-brand-500" />
            <span>{{ item }}</span>
          </li>
        </ul>
      </section>
    </div>

    <template #footer>
      <div class="flex justify-end">
        <button type="button" class="btn-primary" @click="open = false">Entendido</button>
      </div>
    </template>
  </Modal>
</template>
