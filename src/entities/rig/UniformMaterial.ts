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
        float waist = (1.-smoothstep(.16,.54,h));
        float fold=109.*h+3.5*sin(17.*vKit.x+6.*h)+14.*vKit.x;
        float close=1.-smoothstep(.003,.013,fwidth(vKit.x));
        jersey*=1.+waist*(.09*sin(curve*77.)+close*.125*sin(fold));
        float stitch=sin(530.*vKit.y)*sin(408.*vKit.x);
        jersey*=1.+.064*stitch*(1.-smoothstep(.002,.005,fwidth(vKit.y)));
        diffuseColor.rgb = mix(jersey, trim, clamp(detail*0.8 + seam,0.0,1.0));
      `,
      );
  };
  return material;
}
