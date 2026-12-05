/**
 * El viento sobre el césped de GrassField: la foto pintada en un <canvas> con WebGL 2, en un solo triángulo que cubre
 * el lienzo y un sombreador que mueve un poco las briznas. Antes lo hacía Three.js, que eran 736 kB (187 kB comprimidos)
 * para esto mismo; aquí se hace a mano lo que hacía por debajo, con el mismo resultado:
 * - la foto se sube como sRGB (SRGB8_ALPHA8, con mipmaps), así que el sombreador mezcla los colores en lineal y al final
 *   los vuelve a sRGB, como `colorSpace = SRGBColorSpace` y `#include <colorspace_fragment>`;
 * - volteada en vertical (flipY), sin conversión de color del navegador y sin premultiplicar el alfa.
 */

const VERTEX = `#version 300 es
in vec2 aPosition;
out vec2 vPhoto;
uniform vec2 uCrop;
void main() {
  vec2 uv = aPosition * 0.5 + 0.5;
  vPhoto = vec2(0.5 + (uv.x - 0.5) * uCrop.x, 1.0 - (1.0 - uv.y) * uCrop.y);
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vPhoto;
out vec4 fragColor;
uniform sampler2D uPhoto;
uniform vec2 uPhotoPixel;
uniform float uTime;

float grassMask(vec3 color) {
  return smoothstep(0.014, 0.055, color.g - max(color.r, color.b));
}

vec3 toSrgb(vec3 linear) {
  return mix(pow(linear, vec3(0.41666)) * 1.055 - vec3(0.055), linear * 12.92, vec3(lessThanEqual(linear, vec3(0.0031308))));
}

void main() {
  vec3 original = texture(uPhoto, vPhoto).rgb;
  float foreground = 1.0 - smoothstep(0.10, 0.53, vPhoto.y);
  float grass = grassMask(original) * foreground;

  // Rachas superpuestas de menos de dos píxeles. La pintura y el horizonte quedan fijos.
  float gust = sin(dot(vPhoto, vec2(19.0, 24.0)) - 0.95 * uTime);
  float flutter = sin(dot(vPhoto, vec2(58.0, -47.0)) + 1.65 * uTime);
  vec2 drift = vec2(1.3 * gust + 0.5 * flutter, 0.35 * gust - 0.15 * flutter);
  vec3 displaced = texture(uPhoto, vPhoto + drift * uPhotoPixel * foreground).rgb;
  vec3 color = mix(original, displaced, grass * grassMask(displaced));

  fragColor = vec4(toSrgb(color), 1.0);
}
`;

export interface GrassWind {
  /** Tamaño del lienzo en píxeles de pantalla y encuadre de la foto (como object-fit: cover). */
  resize(width: number, height: number, pixelRatio: number, crop: [number, number], photoPixel: [number, number]): void;
  /** Pinta un fotograma con el viento en el segundo `time`. */
  draw(time: number): void;
  dispose(): void;
}

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

/** Prepara el lienzo con la foto; null si el navegador no puede (el fondo se queda con la foto fija). */
export function createGrassWind(gl: WebGL2RenderingContext, image: HTMLImageElement): GrassWind | null {
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);

  // Un triángulo que desborda el lienzo y lo cubre entero: lo de fuera se recorta.
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'aPosition');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);

  const uPhoto = gl.getUniformLocation(program, 'uPhoto');
  const uCrop = gl.getUniformLocation(program, 'uCrop');
  const uPhotoPixel = gl.getUniformLocation(program, 'uPhotoPixel');
  const uTime = gl.getUniformLocation(program, 'uTime');
  gl.uniform1i(uPhoto, 0);
  gl.disable(gl.DEPTH_TEST);

  return {
    resize(width, height, pixelRatio, crop, photoPixel) {
      const canvas = gl.canvas as HTMLCanvasElement;
      canvas.width = Math.floor(width * pixelRatio);
      canvas.height = Math.floor(height * pixelRatio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uCrop, crop[0], crop[1]);
      gl.uniform2f(uPhotoPixel, photoPixel[0], photoPixel[1]);
    },
    draw(time) {
      gl.uniform1f(uTime, time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
