/** O quanto a borda do vidro desloca o que está atrás, em px. */
export const LENS_SCALE = 44;

/**
 * O mapa de refração de um vidro de cantos arredondados, em RGBA: vermelho é o desvio horizontal e
 * verde, o vertical (128 é nenhum). Só a borda desvia, sempre para dentro, e cada vez menos até
 * `bezel` px do contorno, como numa lente de borda curva.
 */
export function lensMap(width: number, height: number, radius: number, bezel: number) {
  const data = new Uint8ClampedArray(width * height * 4);
  const r = Math.min(radius, width / 2, height / 2);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const px = x + 0.5 - width / 2;
      const py = y + 0.5 - height / 2;
      const qx = Math.abs(px) - (width / 2 - r);
      const qy = Math.abs(py) - (height / 2 - r);
      // A distância até o contorno e a direção que aponta para fora dele.
      const corner = qx > 0 && qy > 0;
      const length = corner ? Math.hypot(qx, qy) : Math.max(qx, qy);
      const depth = r - length;
      const nx = corner ? qx / length : qx > qy ? 1 : 0;
      const ny = corner ? qy / length : qx > qy ? 0 : 1;
      const bend = depth >= bezel ? 0 : (1 - Math.max(0, depth) / bezel) ** 2;
      const at = (y * width + x) * 4;
      data[at] = 128 - Math.sign(px) * nx * bend * 127;
      data[at + 1] = 128 - Math.sign(py) * ny * bend * 127;
      data[at + 2] = 128;
      data[at + 3] = 255;
    }
  }
  return data;
}
