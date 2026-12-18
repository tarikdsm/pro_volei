import { MeshStandardMaterial, type Texture } from 'three';

interface Prints {
  readonly front: Texture;
  readonly back: Texture;
}

/** A estampa é tinta no tecido. As coordenadas vêm da malha de repouso antes
 * do skinning, logo sobem com os ombros e giram junto do peito. */
export function makeShirt(
  color: number,
  width: number,
  height: number,
  prints?: Prints,
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ color, roughness: 0.73, vertexColors: true });
  if (prints) {
    for (const texture of [prints.front, prints.back]) texture.anisotropy = 4;
    material.addEventListener('dispose', () => {
      prints.front.dispose();
      prints.back.dispose();
    });
  }
  material.customProgramCacheKey = () => (prints ? 'jersey-print' : 'jersey-plain');
  material.onBeforeCompile = (shader) => {
    shader.uniforms.kitScale = { value: [width, height] };
    if (prints) {
      shader.uniforms.frontKit = { value: prints.front };
      shader.uniforms.backKit = { value: prints.back };
    }
    shader.vertexShader =
      'varying vec3 vKit; uniform vec2 kitScale;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vKit = position / kitScale.xyx;',
      );
    shader.fragmentShader =
      'varying vec3 vKit;\n' +
      (prints ? 'uniform sampler2D frontKit,backKit;\n' : '') +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float h=clamp((vKit.y-.976)*2.13,0.,1.);
        float side=abs(vKit.x);
        float edge=side-.11-.081*h*h;
        float curve=h-.78*side;
        float aa=clamp(fwidth(side)*.56,.001,.009);
        float seam=1.-smoothstep(.004-aa,.004+aa,abs(edge));
        float dart=abs(curve-.742);
        vec3 jersey=diffuseColor.rgb;
        vec3 trim=mix(vec3(.11,.96,1.),vec3(1.,.69,.12),step(jersey.b,jersey.r));
        jersey*=.49+smoothstep(.015,.67,h)*.65;
        jersey*=1.-.48*smoothstep(.004,.012,edge);
        float waist=1.-smoothstep(.16,.54,h);
        float fold=109.*h+3.5*sin(17.*vKit.x+6.*h)+14.*vKit.x;
        float close=1.-smoothstep(.003,.013,fwidth(vKit.x));
        float band=curve*8.-1.45;
        jersey*=1.+waist*(.08*sin(curve*77.)+close*.12*sin(fold));
        jersey*=1.+.18*smoothstep(.16,.23,fract(band))*(1.-smoothstep(.29,.64,fract(band)))*(1.-smoothstep(.4,.76,h));
        float stitch=sin(530.*vKit.y)*sin(408.*vKit.x);
        jersey*=1.+.064*stitch*(1.-smoothstep(.002,.005,fwidth(vKit.y)));
        float shoulder=(1.-smoothstep(.009-aa,.009+aa,dart))*smoothstep(.11-.042*step(.0,vKit.z),.14,side);
        float sleeve=smoothstep(.8,.88,h)*smoothstep(.15,.204,side);
        jersey=mix(jersey,trim,clamp(seam*.89+shoulder+.4*sleeve,0.,1.));
        float collar=length(vKit.xz);
        jersey=mix(jersey,vec3(.89,.94,1.),(1.-smoothstep(.078-aa,.078+aa,collar))*step(1.34,vKit.y));
        float chest=step(.06,abs(vKit.z))*(1.-smoothstep(.135,.146,side));
        vec2 mark=(vKit.xy-vec2(.092,1.328))*35.;
        float slash=mark.x-.48*mark.y;
        vec3 badge=mix(trim,vec3(1.),step(.0,slash));
        float logo=1.-smoothstep(.105-aa*28.,.105+aa*28.,abs(abs(slash)-.147));
        jersey=mix(jersey,badge,chest*step(.0,vKit.z)*logo*(1.-smoothstep(.25,.36,abs(mark.y))));
        ` +
          (prints
            ? `
        vec2 uvPrint=vec2(vKit.x*sign(vKit.z),vKit.y-1.259)/vec2(.284,.286)+.5;
        vec4 ink=mix(texture2D(backKit,uvPrint),texture2D(frontKit,uvPrint),step(0.,vKit.z));
        jersey=mix(jersey,ink.rgb*1.13,ink.a*chest*step(abs(uvPrint.y-.5),.5));`
            : '') +
          '\ndiffuseColor.rgb=jersey;\n',
      );
  };
  return material;
}
