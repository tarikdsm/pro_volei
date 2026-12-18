import type { MeshStandardMaterial } from 'three';

/** Reflexo alongado na direção da mecha. A tangente acompanha o mesmo
 * skinning da normal. A frequência fina some além do limite de amostragem. */
export function finishHair(material: MeshStandardMaterial, number: number): void {
  material.roughness = 0.68;
  material.customProgramCacheKey = () => 'fiber';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.coils = { value: number === 6 ? 1 : 0 };
    shader.vertexShader =
      'attribute vec4 fiber; varying vec4 vFiber; varying vec3 vScalp;\n' +
      shader.vertexShader.replace(
        '#include <skinnormal_vertex>',
        `#include <skinnormal_vertex>
   vFiber=vec4(normalMatrix*mat3(skinMatrix)*fiber.xyz,fiber.w);
   vScalp=position;`,
      );
    shader.fragmentShader =
      'varying vec4 vFiber; varying vec3 vScalp;uniform float coils;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
   #include <color_fragment>
   vec3 P=vScalp*412.;
   float k=vFiber.w+2.*sin(vScalp.y*56.+vFiber.w*.18)+1.6*sin(vScalp.x*79.+vScalp.z*23.);
   float fade=1.-smoothstep(.55,4.,fwidth(k));
   float thread=sin(1.23*k)+.54*sin(2.9*k+3.3);
   float groupNoise=sin(k*.348)+.47*sin(k*.77+2.);
   float pattern=.26*groupNoise+.31*thread*fade;
   vec3 whorl=P+1.23*sin(.91*P.yzx)+.84*cos(P.zxy*.72);
   float curls=sin(whorl.x)*sin(whorl.z)+sin(whorl.y+whorl.x*.68);
   float antialias=1.-smoothstep(.55,4.,length(fwidth(P)));
   pattern=mix(pattern,curls*.57,coils*antialias);
   pattern*=1.-smoothstep(5.,20.,fwidth(k));
   diffuseColor.rgb*=.89+.49*pattern;
  `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
   vec3 V=normalize(vViewPosition);
   vec3 axis=vFiber.xyz-normal*dot(vFiber.xyz,normal)+vec3(.001);
   vec3 T=normalize(axis);
   vec3 H=normalize(V+vec3(.48,.79,.52));
   float halfAngle=dot(T,H)+.095*pattern;
   float diffuseSheen=exp(-14.*pow(abs(halfAngle-.16),2.));
   float glint=exp(-62.*pow(abs(halfAngle+.015),2.));
   float light=max(.0,dot(normal,normalize(vec3(.52,1.,.19))));
   float fresnel=pow(1.-clamp(dot(normal,V),0.,1.),3.);
   vec3 tint=sqrt(diffuseColor.rgb);
   float scatter=mix(.89,.65,coils);
   outgoingLight+=scatter*light*(.76+.35*pattern)*((vec3(.038,.025,.019)+.19*tint)*diffuseSheen+vec3(.11,.092,.082)*glint);
   outgoingLight+=vec3(.071,.09,.14)*fresnel*(1.+.42*pattern);
   outgoingLight+=coils*vec3(.054,.048,.055)*pow(max(0.,pattern),2.)*(.35+.65*light);
   outgoingLight*=1.+.17*pattern;
   #include <opaque_fragment>
  `,
        );
  };
  material.needsUpdate = true;
}
