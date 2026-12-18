import { MeshStandardMaterial } from 'three';
import { ATHLETE_REST_POSE } from './AthleteSkeleton';

/** Cor no espaço de repouso e luz na pose final. Os fios seguem o coque ou rabo
 * de cavalo, sem deslizar com a câmera. Filtra padrões abaixo de dois pixels. */
export function makeFinish(region: 'hair' | 'skin', color: number, width: number, height: number) {
  const hair = region === 'hair';
  const material = new MeshStandardMaterial({ color, roughness: hair ? 0.48 : 0.63 });
  material.customProgramCacheKey = () => region;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.headScale = { value: [width, height, ATHLETE_REST_POSE.head[1]] };
    shader.vertexShader =
      'varying vec3 vHead; uniform vec3 headScale;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvHead = position / headScale.xyx - vec3(0.,headScale.z,0.);',
      );
    shader.fragmentShader =
      'varying vec3 vHead;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\n' +
            (hair
              ? `float tail=smoothstep(.115,.152,-vHead.z);
      float a=atan(vHead.x,vHead.y+.032);
      float strand=mix(a+vHead.z*(2.5+4.*sin(a)),atan(vHead.x,vHead.z+.176)+vHead.y,tail);
      float wave=sin(strand*13.)+.44*sin(37.*strand+vHead.z*33.);
      float bundle=wave*(1.-smoothstep(.055,.21,fwidth(strand)));
      diffuseColor.rgb*=.92+.135*bundle;`
              : `vec2 face=vec2(abs(vHead.x),vHead.y);
      float cheek=1.-smoothstep(0.,.035,distance(face,vec2(.048,-.021)));
      float eye=1.-smoothstep(.005,.025,distance(face,vec2(.032,.008)));
      float shade=smoothstep(.05,.076,vHead.z);
      diffuseColor.rgb*=1.+shade*(vec3(.09,-.14,-.07)*cheek-.24*eye);`),
        )
        .replace(
          '#include <opaque_fragment>',
          `float contour=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      outgoingLight+=` +
            (hair
              ? `vec3(.079,.098,.15)*contour*(1.+.3*bundle);
      outgoingLight*=1.+.078*bundle;`
              : `vec3(.115,.068,.054)*contour;`) +
            '\n#include <opaque_fragment>',
        );
  };
  return material;
}
