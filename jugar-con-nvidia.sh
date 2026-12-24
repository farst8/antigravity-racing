#!/bin/sh
# Abre el juego con la gráfica NVIDIA en un portátil con dos gráficas.
#
# Cada navegador y escritorio lo consigue de una forma distinta, así que la primera vez prueba varias en una
# ventana pequeña, se queda con la primera que dibuje de verdad con la NVIDIA y la recuerda.
# Si ninguna funciona, abre el juego igualmente con la gráfica de siempre.
#
#   ./jugar-con-nvidia.sh             Brave, Chrome o Chromium; después, Firefox
#   ./jugar-con-nvidia.sh firefox     solo Firefox
#   ./jugar-con-nvidia.sh probar      olvida lo aprendido y vuelve a probar
#   ./jugar-con-nvidia.sh pistas      solo prepara las pistas originales, sin abrir el juego
#
# Si en la carpeta que contiene la del juego está tu copia del cartucho de F-Zero X (.z64, .n64 o .v64), deja junto a ella sus trazados en
# pistas-originales.js, para que el juego los encuentre solo: el navegador no puede leer el cartucho por su cuenta. Ni sale nada de tu
# equipo ni se guarda nada en la carpeta del juego.
#
# El resultado de las pruebas queda en nvidia-diagnostico.txt, junto a este archivo. No se envía a ningún sitio.

aqui=$(cd "$(dirname "$0")" && pwd)
datos="${XDG_DATA_HOME:-$HOME/.local/share}/carrera-antigravedad"
informe="$aqui/nvidia-diagnostico.txt"
registro="$datos/prueba.log"
sonda="$datos/sonda.html"
buscada=${GRAFICA_BUSCADA:-NVIDIA|GeForce}
mkdir -p "$datos/prueba"

url() { printf 'file://'; printf %s "$1" | sed 's/%/%25/g; s/ /%20/g; s/#/%23/g; s/?/%3F/g'; }
anota() { printf '%s\n' "$*" | tee -a "$informe"; }
primero() { for orden in "$@"; do command -v "$orden" 2>/dev/null && return; done; return 1; }

# octetos ARCHIVO DESDE CUANTOS: esos bytes, en hexadecimal y seguidos.
octetos() { od -An -v -tx1 -j "$2" -N "$3" "$1" 2>/dev/null | tr -d ' \n'; }

# Saca del cartucho su cabecera, que dice en qué orden van los bytes, y los 48384 en que están las 24 pistas (fzerox, course_data).
prepara_pistas() {
  carpeta=$(dirname "$aqui")
  salida="$carpeta/pistas-originales.js"
  for cartucho in "$carpeta"/*.[zZnNvV]64; do
    [ -r "$cartucho" ] || continue
    # Los cuatro primeros bytes dan el orden, y los otros, el código CFZ del juego y la letra de su edición: E, P o J.
    case "$(octetos "$cartucho" 0 4)$(octetos "$cartucho" 56 8)" in
      80371240??????43465a45??|37804012????43??5a46??45|4012378043????????455a46) desde=2806240 ;;
      80371240??????43465a50??|37804012????43??5a46??50|4012378043????????505a46) desde=2883120 ;;
      80371240??????43465a4a??|37804012????43??5a46??4a|4012378043????????4a5a46) desde=2807392 ;;
      *) continue ;;
    esac
    [ "$salida" -nt "$cartucho" ] && return
    {
      printf 'window.pistasOriginales="'
      { head -c 64 "$cartucho"; tail -c +$((desde + 1)) "$cartucho" | head -c 48384; } | base64 | tr -d '\n'
      printf '";\n'
    } 2>/dev/null > "$salida.nuevo" && mv -f "$salida.nuevo" "$salida" && echo "Pistas originales preparadas con $(basename "$cartucho")."
    return
  done
}
prepara_pistas
[ "$1" = pistas ] && exit

chromium=$(primero brave brave-browser brave-browser-stable google-chrome google-chrome-stable chromium chromium-browser)
firefox=$(primero firefox)
[ "$1" = firefox ] && chromium=
[ "$1" = probar ] && rm -f "$datos/modo"

# Variables del controlador de NVIDIA para pedir su gráfica (README del controlador, PRIME Render Offload).
con_nvidia() { env __NV_PRIME_RENDER_OFFLOAD=1 __GLX_VENDOR_LIBRARY_NAME=nvidia __VK_LAYER_NV_optimus=NVIDIA_only "$@"; }

# Archivo que obliga a EGL a usar el controlador de NVIDIA, y su nodo de dibujo (/dev/dri/renderD129, por ejemplo).
egl=/usr/share/glvnd/egl_vendor.d/10_nvidia.json
nodo=
for tarjeta in /sys/class/drm/renderD*; do
  [ "$(cat "$tarjeta/device/vendor" 2>/dev/null)" = 0x10de ] && nodo="/dev/dri/${tarjeta##*/}"
done

# abre MODO PERFIL PAGINA [opciones]: lanza el navegador de ese modo.
abre() {
  modo=$1 perfil=$2 pagina=$3
  shift 3
  case $modo in chromium-*)
    set -- --user-data-dir="$perfil" --no-first-run --no-default-browser-check --ignore-gpu-blocklist \
      --disable-component-update --disable-background-networking --disable-sync --disable-default-apps --disable-extensions \
      --autoplay-policy=no-user-gesture-required "$@" --app="$pagina" ;;
  esac
  case $modo in
    chromium-glx) con_nvidia "$chromium" --ozone-platform=x11 --use-angle=gl "$@" ;;
    chromium-egl) con_nvidia "$chromium" --ozone-platform=x11 --use-angle=gl-egl "$@" ;;
    chromium-egl-nvidia) con_nvidia env __EGL_VENDOR_LIBRARY_FILENAMES="$egl" "$chromium" --ozone-platform=x11 --use-angle=gl-egl "$@" ;;
    chromium-wayland) con_nvidia env __EGL_VENDOR_LIBRARY_FILENAMES="$egl" "$chromium" --ozone-platform=wayland ${nodo:+--render-node-override="$nodo"} "$@" ;;
    chromium-vulkan) con_nvidia "$chromium" --ozone-platform=x11 --use-angle=vulkan --enable-features=Vulkan,DefaultANGLEVulkan,VulkanFromANGLE "$@" ;;
    chromium-prime) env DRI_PRIME=1 "$chromium" --use-angle=gl "$@" ;;
    chromium-normal) "$chromium" "$@" ;;
    firefox-*)
      mkdir -p "$perfil"
      printf 'user_pref("%s", %s);\n' webgl.force-enabled true webgl.disabled false media.autoplay.default 0 \
        browser.shell.checkDefaultBrowser false datareporting.policy.dataSubmissionEnabled false browser.aboutwelcome.enabled false \
        browser.dom.window.dump.enabled true devtools.console.stdout.content true > "$perfil/user.js"
      set -- --no-remote --profile "$perfil" "$@" "$pagina"
      case $modo in
        firefox-x11) con_nvidia env MOZ_ENABLE_WAYLAND=0 "$firefox" "$@" ;;
        firefox-egl) con_nvidia env MOZ_ENABLE_WAYLAND=0 MOZ_X11_EGL=1 __EGL_VENDOR_LIBRARY_FILENAMES="$egl" "$firefox" "$@" ;;
        firefox-wayland) con_nvidia env MOZ_ENABLE_WAYLAND=1 __EGL_VENDOR_LIBRARY_FILENAMES="$egl" "$firefox" "$@" ;;
        firefox-prime) env DRI_PRIME=1 "$firefox" "$@" ;;
        firefox-normal) env MOZ_ENABLE_WAYLAND=0 "$firefox" "$@" ;;
      esac ;;
  esac
}

# prueba MODO: verdadero si ese modo dibuja con la gráfica buscada.
prueba() {
  : > "$registro"
  rm -rf "$datos/prueba/$1"
  case $1 in
    chromium-*) abre "$1" "$datos/prueba/$1" "$(url "$sonda")" --enable-logging=stderr --window-size=360,240 >"$registro" 2>&1 & ;;
    *) abre "$1" "$datos/prueba/$1" "$(url "$sonda")" --width 360 --height 240 >"$registro" 2>&1 & ;;
  esac
  espera=0
  while [ $espera -lt 24 ] && ! grep -q 'GRAFICA:' "$registro"; do sleep 0.5; espera=$((espera + 1)); done
  # Cierra solo el navegador de la prueba, que se reconoce por su perfil.
  pkill -f -- "$datos/prueba/$1" 2>/dev/null
  wait 2>/dev/null
  usada=$(sed -n 's/.*GRAFICA:\([^"]*\)FIN.*/\1/p' "$registro" | head -n 1)
  anota "  $1: ${usada:-no ha llegado a abrirse}"
  [ -n "$usada" ] || grep -iE 'error|fail|gpu|vulkan|egl|glx' "$registro" | cut -c1-220 | head -n 6 >> "$informe"
  printf %s "$usada" | grep -qE "$buscada"
}

if [ -z "$chromium$firefox" ]; then
  echo 'No encuentro Brave, Chrome, Chromium ni Firefox instalados.' >&2
  exit 1
fi

guardado=$(cat "$datos/modo" 2>/dev/null)
case $guardado in
  chromium-*) [ -n "$chromium" ] || guardado= ;;
  firefox-*) [ -n "$firefox" ] || guardado= ;;
esac

if [ -z "$guardado" ]; then
  cat > "$sonda" <<'FIN'
<!doctype html><title>Prueba de gráfica</title><body style="background:#0b0f1e;color:#dfe4f2;font:16px sans-serif">Probando la gráfica…
<script>
const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' });
const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
console.log('GRAFICA:' + (gl ? gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : 'sin WebGL') + 'FIN');
</script>
FIN
  {
    echo "Pruebas del $(date '+%F %T')"
    (. /etc/os-release 2>/dev/null; echo "Sistema: ${PRETTY_NAME:-desconocido}, núcleo $(uname -r)")
    echo "Escritorio: ${XDG_CURRENT_DESKTOP:-?}, sesión ${XDG_SESSION_TYPE:-?}, DISPLAY ${DISPLAY:-ninguno}"
    echo "Controlador NVIDIA: $(sed -n 1p /proc/driver/nvidia/version 2>/dev/null || true)"
    command -v lspci >/dev/null 2>&1 && lspci 2>/dev/null | grep -iE 'vga|3d controller|display'
    echo "Nodo de dibujo de la NVIDIA: ${nodo:-no aparece}"
    echo "Navegadores: ${chromium:-sin Chromium}, ${firefox:-sin Firefox}"
    ls /usr/share/glvnd/egl_vendor.d /usr/share/vulkan/icd.d 2>/dev/null | tr '\n' ' '; echo
  } > "$informe"
  echo 'Busco la forma de usar la NVIDIA: verás abrirse y cerrarse varias ventanas pequeñas.'
  modos=
  [ -n "$chromium" ] && modos='chromium-glx chromium-egl chromium-egl-nvidia chromium-vulkan chromium-wayland chromium-prime'
  [ -n "$firefox" ] && modos="$modos firefox-x11 firefox-egl firefox-wayland firefox-prime"
  for candidato in $modos; do
    if prueba "$candidato"; then guardado=$candidato; break; fi
  done
  rm -rf "$datos/prueba" "$registro"
  if [ -n "$guardado" ]; then
    echo "$guardado" > "$datos/modo"
    anota "Elegido: $guardado"
  else
    # Aun sin la NVIDIA merece la pena esta ventana: perfil limpio, a pantalla completa y sin otras pestañas.
    guardado=firefox-normal
    [ -n "$firefox" ] || guardado=chromium-normal
    anota 'Ninguna forma usa la NVIDIA: abro el juego con la gráfica de siempre.'
  fi
fi

echo "Abriendo el juego ($guardado)."
case $guardado in
  chromium-*) abre "$guardado" "$datos/chromium" "$(url "$aqui/index.html")" --start-fullscreen >/dev/null 2>&1 ;;
  *) abre "$guardado" "$datos/firefox" "$(url "$aqui/index.html")" --kiosk >/dev/null 2>&1 ;;
esac
