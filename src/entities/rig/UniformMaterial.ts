import { MeshStandardMaterial } from 'three';

/**
 * Recortes do uniforme no espaço de repouso, antes do skinning. Gradiente, painéis e frisos
 * aderem ao tecido mesmo na torção do tronco. Não requer textura nem passe extra.
 */
export function makeShirt(color: number, width: number, height: number): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ color, roughness: 0.68, vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.kitScale = { value: [width, height] };
    shader.vertexShader =
      `
      varying vec2 vKit;
      uniform vec2 kitScale;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vKit = position.xy / kitScale;',
      );
    shader.fragmentShader =
      'varying vec2 vKit;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float h = clamp((vKit.y - 0.986) * 2.13, 0.0, 1.0);
        float edge = abs(vKit.x) - 0.117 - 0.06*h*h;
        float curve = h - 0.58 * abs(vKit.x);
        float detail = 1.0 - smoothstep(0.002, 0.01, abs(edge));
        float seam = (1.0 - smoothstep(0.006,0.014,abs(curve-0.773))) * smoothstep(0.05,0.1,abs(vKit.x));
        vec3 jersey = diffuseColor.rgb;
        vec3 trim = mix(vec3(0.11,0.96,1.0),vec3(1.0,0.69,0.12),step(jersey.b,jersey.r));
        jersey *= 0.59 + smoothstep(0.03,0.57,h)*0.55;
        jersey *= 1.0 - 0.35 * smoothstep(0.0,0.013,edge);
        jersey *= 1.0 + (1.0-smoothstep(0.1,0.46,h)) * 0.17*sin(curve*77.0);
        diffuseColor.rgb = mix(jersey, trim, clamp(detail*0.8 + seam,0.0,1.0));
      `,
      );
  };
  return material;
}
