import type { MeshStandardMaterial } from 'three';
import type { AthleteBodyOptions } from '../AthleteBodyGeometry';
import { ATHLETE_REST_POSE } from '../AthleteSkeleton';
import { features } from './FaceSculpt';

// Máscaras em milímetros na superfície da própria cabeça. A derivada de tela
// filtra os cílios finos e os reflexos da íris quando a câmera se afasta.
const portrait = `
varying vec3 vPortrait;
varying vec2 vMood;
uniform vec4 faceTraits;
uniform float irisTone;\nuniform vec4 browLine;

float insideInk(float signedDistance,float aa){
 return 1.-smoothstep(-aa,aa,signedDistance);
}
float blush(vec2 coords,vec2 span){
 vec2 uv=coords/span;
 return exp(-dot(uv,uv));
}

vec3 featuresPaint(vec3 skin,vec3 at,vec2 mood,float pixel){
 float smile=mood.x,blink=mood.y;
 float ax=abs(at.x),y=at.y;
 float aa=clamp(pixel*.61,.25,3.);
 vec2 cheek=vec2(ax-48.,y+19.);
 float warm=blush(cheek,vec2(22.,16.));
 skin*=vec3(1.)+warm*vec3(.12,-.16,-.115);
 // Contorno das maçãs, têmporas, linha do cabelo e queixo.
 skin*=1.-.11*smoothstep(59.,80.,ax)-.19*smoothstep(42.,68.,y);
 float ex=ax-31.*faceTraits.x;
 float q=ex/(16.4+1.*faceTraits.x);
 float ey=(y-(1.4+.58*ex*faceTraits.y+browLine.x))/browLine.y;
 float f=1.-q*q;
 float open=max(.0,1.-blink);
 float top=mix(-2.5*f,(8.05-1.65*smile)*f*(1.-.1*q),open);
 float bottom=mix(-2.5*f,(-5.42+1.7*smile)*f*(1.+.074*q),open);
 vec3 liner=vec3(.015,.007,.012);
 vec3 hair=mix(vec3(.029,.012,.016),skin*.15,.39);
 float socket=blush(vec2(ex,ey-4.),vec2(21.,12.));
 vec3 ink=skin*(1.-.27*socket);
 if(browLine.w>.0 && pixel<3.){
  vec2 cell=at.xy/4.7;
  vec2 jitter=fract(sin(floor(cell)*mat2(36.2,41.77,88.1,21.312))*137.8);
  float speck=length(fract(cell)-.14-.69*jitter);
  float area=blush(vec2(ax-34.,y+15.),vec2(25.,8.));
  ink*=1.-area*browLine.w*insideInk(speck-.18*jitter.x,.04+.1*pixel)*(1.-smoothstep(.9,3.,pixel));
 }
 ink*=1.-.27*blush(vec2(ex,ey-top-3.7),vec2(13.,1.4));
 ink*=1.-.15*blush(vec2(ex,ey-bottom+2.),vec2(12.,1.8));
 // Esclerótica sombreada, íris radial, pupila e dois reflexos.
 float box=max(max(ey-top,bottom-ey),abs(ex)-17.3);
 vec3 eye=vec3(.89,.856,.824)*(.76+.24*smoothstep(0.,6.,top-ey));
 vec2 ep=vec2(ex+1.4,ey-.72-.01*ex);
 float d=length(ep);
 float r=clamp(d/8.65,0.,1.);
 vec3 iris=mix(vec3(.256,.092,.028),vec3(.14,.31,.27),smoothstep(.36,.86,irisTone));
 iris=mix(iris,vec3(.107,.26,.465),smoothstep(.83,1.,irisTone));
 float stria=sin(23.*atan(ep.x,ep.y)+2.4*r);
 iris*=.64+.1*stria+.45*smoothstep(-1.,6.,-ep.y);
 iris=mix(iris,liner,.98*smoothstep(.72,.98,r));
 iris=mix(iris,vec3(.004,.004,.009),insideInk(d-4.7,aa));
 eye=mix(eye,iris,insideInk(d-8.6,aa));
 ep.x*=sign(at.x);
 eye+=vec3(1.24)*insideInk(length(ep-vec2(-2.35,2.6))-1.81,aa);
 eye+=vec3(.63,.79,1.)*insideInk(length(ep-vec2(2.75,-3.25))-.8,aa);
 ink=mix(ink,eye,insideInk(box,aa)*smoothstep(.06,.39,open));
 float lash=abs(ey-top-.61)-mix(.82,1.56,smoothstep(-.58,.5,q));
 float wing=abs(ey-.69*(ex-17.))-(1.65-.31*(ex-17.));
 float flick=max(wing,max(17.-ex,ex-22.));
 ink=mix(ink,liner,insideInk(min(flick,max(lash,abs(ex)-17.75)),aa));
 float lower=max(abs(ey-bottom)-.47,abs(ex-4.)-13.);
 ink=mix(ink,liner,.79*insideInk(lower,aa));
 // Sobrancelha, com arco mais alto no terço lateral.
 float bx=(ex-.25)/20.5;
 float by=17.6+browLine.x+2.55*smile+4.18*browLine.z*(1.-1.3*pow(abs(bx-.12),2.))+ex*.21*faceTraits.y;
 float thickness=2.37-.51*bx-.43*(browLine.z-1.)-1.85*smoothstep(.37,1.1,abs(bx));
 float brow=max(abs(y-by)-thickness,abs(ex-.25)-20.45);
 ink=mix(ink,hair,insideInk(brow,aa));
 // Ponte contínua, sombra das narinas e sulco do lábio.
 float scale=faceTraits.z;
 ink*=1.-.19*blush(vec2(ax-9.8*scale,y+12.),vec2(5.,16.));
 ink+=.084*skin*blush(vec2(ax,y+14.),vec2(3.3,16.));
 ink*=1.-.19*blush(vec2(ax,y+31.),vec2(15.,3.9));
 ink*=1.-.52*blush(vec2(ax-8.2*scale,y+29.2-.22*(ax-7.)),vec2(3.4,1.56));
 ink*=1.-.105*blush(vec2(ax,y+39.),vec2(3.1,6.));
 float mouth=(22.+4.5*smile)*faceTraits.w;
 float a=ax/mouth,full=max(0.,1.-a*a);
 float line=-52.2+browLine.x*.56+(.47+2.9*smile)*a*a+.69*exp(-pow(abs(ax-5.)*.29,2.));
 float gap=(.46+3.86*smile)*full;
 float high=line+gap+(3.83-.95*smile)*full;
 float low=line-gap-5.3*full;
 float outline=max(ax-mouth,max(y-high,low-y));
 vec3 lips=mix(skin*vec3(.78,.254,.33),vec3(.37,.058,.065),.42);
 lips*=.78+.34*(1.-smoothstep(line-1.,line+1.,y));
 lips+=vec3(.122,.036,.04)*blush(vec2(ax,y-low-1.7),vec2(11.,1.3));
 ink*=1.-.12*blush(vec2(ax,y-low+1.9),vec2(14.,2.6));
 ink=mix(ink,lips,insideInk(outline,aa+.43));
 vec3 teeth=mix(vec3(.052,.006,.011),vec3(.71,.682,.63),smoothstep(-gap*.53,-gap*.25+.25,y-line)*smoothstep(.21,.61,smile)*(1.-smoothstep(.64,.88,a)));
 ink=mix(ink,teeth,insideInk(max(abs(y-line)-max(gap,.57),ax-mouth),aa));
 ink*=1.-.29*blush(vec2(ax-mouth,y-line),vec2(2.5,2.1));
 return ink;
}
`;

/** A pose de expressão vem dos mesmos pesos que o replay grava e interpola. */
export function finishSkin(skin: MeshStandardMaterial, form: AthleteBodyOptions): void {
  const { eyes, tilt, nose, mouth, iris } = features(form.number);
  skin.customProgramCacheKey = () => 'sculpted-skin';
  skin.onBeforeCompile = (shader) => {
    shader.uniforms.faceTraits = { value: [eyes, tilt, nose, mouth] };
    shader.uniforms.irisTone = { value: iris };
    const n = form.number ?? 0;
    shader.uniforms.browLine = {
      value: [
        Math.sin(n * 1.7) * 1.64,
        0.964 + 0.088 * Math.sin(n * 2.72),
        1 + 0.38 * Math.sin(n * 1.82),
        [1, 5, 9, 11].includes(n) ? 0.54 : 0,
      ],
    };
    shader.uniforms.proportions = {
      value: [form.buildScale ?? 1, form.heightScale ?? 1, ATHLETE_REST_POSE.head[1]],
    };
    shader.vertexShader =
      'varying vec3 vPortrait; varying vec2 vMood; uniform vec3 proportions;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
   #include <begin_vertex>
   vPortrait=(position/proportions.xyx-vec3(0.,proportions.z,0.))*1000.;
   vMood=vec2(morphTargetInfluences[0],morphTargetInfluences[1]);
  `,
      );
    shader.fragmentShader =
      portrait +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
    #include <color_fragment>
    float px=length(fwidth(vPortrait.xy))*.707;
    if(vPortrait.z>35. && abs(vPortrait.x)<78. && vPortrait.y<80. && vPortrait.y>-90.){
     float strength=1.-smoothstep(8.,29.,px);
     vec3 base=diffuseColor.rgb;
     diffuseColor.rgb=mix(base,featuresPaint(base,vPortrait,vMood,px),strength*smoothstep(35.,65.,vPortrait.z));
    }
   `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
    vec3 viewN=normalize(vViewPosition);
    float rim=pow(1.-clamp(dot(normal,viewN),0.,1.),3.);
    outgoingLight+=vec3(.089,.056,.055)*rim;
    #include <opaque_fragment>
   `,
        );
  };
  skin.needsUpdate = true;
}
