/* sky.js: light, weather and the final picture.

   Everything here is driven by a dozen numbers kept in SSM.sky.now: what time
   it is, how stormy, how wet, how close the hurricane has come. Change the
   numbers and the sun, sky, clouds, shadows, fog, rain and colour all follow.
   Nothing remembers how it got here, so the director can jump to any moment.

   How the sky is made
     1. Clouds are real volumes. A small shader walks through them once and
        paints the result on a panorama (all the way round, ground to overhead).
        It repaints a thin slice per frame, so clouds drift and grow for almost
        no cost, and the big screen only has to look the answer up.
     2. The dome shader mixes that panorama with the air, sun, moon, stars, the
        storm ceiling, the shelf cloud and the hurricane wall.
     3. The same sky is photographed onto a small cube, and every car bonnet
        and window reflects that.

   Using it from other files
     SSM.sky.preset('storm', 6)      golden noon dusk storm eye blackout dawn
     SSM.sky.set({ wall: 0.5 }, 20)  move only some of the numbers
     SSM.sky.snap()                  finish all changes now
     SSM.sky.lightning()             one bolt, with a flash
     SSM.post                        the look of the final picture, see below */
'use strict';
(() => {
const T = THREE, { clamp, lerp, smooth, inv, TAU } = SSM;

/* Other files may set these. The values here are the neutral ones.
   bloom, saturation, contrast: 1 is normal.     vignette: 0 none, 1 heavy.
   tint: -1 cool teal .. 0 .. 1 warm amber (or a colour such as '#ffd0a0').
   flash: 0..1, washes to white.                 blur: 0..1, speed blur out from the middle of the frame,
   or sideways along blurAngle (radians, 0 is horizontal) when that is a number. */
SSM.post = Object.assign({ bloom: 1, vignette: 0.24, saturation: 1, contrast: 1, tint: 0, flash: 0, blur: 0, blurAngle: null }, SSM.post || {});

/* ---------- the numbers ----------
   hour 0..24 | storm, rain, wind, wall, eye, clouds 0..1 | fog, exposure: 1 is normal
   mist: ground mist 0..1 | bow: rainbow 0..1 | wet: how soaked the ground is 0..1 */
const PRESETS = {
  golden:   { hour: 16.72, storm: 0,    rain: 0,    wind: 0.12, wall: 0, eye: 0, clouds: 0.46, fog: 1,   exposure: 1, mist: 0,    bow: 0,   wet: 0 },
  noon:     { hour: 12.7,  storm: 0,    rain: 0,    wind: 0.14, wall: 0, eye: 0, clouds: 0.42, fog: 0.8, exposure: 1, mist: 0,    bow: 0,   wet: 0 },
  dusk:     { hour: 17.95, storm: 0,    rain: 0,    wind: 0.1,  wall: 0, eye: 0, clouds: 0.5,  fog: 1.1, exposure: 1, mist: 0.12, bow: 0,   wet: 0 },
  storm:    { hour: 16.9,  storm: 1,    rain: 1,    wind: 0.85, wall: 0, eye: 0, clouds: 0.7,  fog: 1,   exposure: 1, mist: 0.1,  bow: 0,   wet: 1 },
  eye:      { hour: 15.2,  storm: 0,    rain: 0,    wind: 0.05, wall: 0, eye: 1, clouds: 0.12, fog: 1,   exposure: 1, mist: 0.16, bow: 0,   wet: 0.8 },
  blackout: { hour: 21.6,  storm: 0.32, rain: 0,    wind: 0.3,  wall: 0, eye: 0, clouds: 0.62, fog: 1,   exposure: 1, mist: 0.12, bow: 0,   wet: 0.75 },
  dawn:     { hour: 7.0,   storm: 0,    rain: 0,    wind: 0.1,  wall: 0, eye: 0, clouds: 0.36, fog: 1,   exposure: 1, mist: 0.3,  bow: 0.6, wet: 0.45 }
};
const now = Object.assign({}, PRESETS.golden), tween = {};
let wantSnap = true, clockW = 0;

const sky = SSM.sky = {
  now, presets: PRESETS, name: 'golden',
  sunDir: new T.Vector3(0, 1, 0),          /* towards whatever is lighting the scene: sun, moon or the eye above */
  colors: { zenith: new T.Color(), horizon: new T.Color(), sun: new T.Color(), haze: new T.Color(), hazeSun: new T.Color() },
  flash: 0, flashScale: 1, autoLightning: true, sun: null,
  preset(name, secs = 3) { const p = PRESETS[name]; if (!p) return; sky.name = name; sky.set(p, secs); if (secs <= 0) sky.snap(); },
  set(o, secs = 3) {
    for (const k in o) { if (!(k in now) || typeof o[k] !== 'number') continue;
      let to = o[k]; if (k === 'hour') { now.hour = ((now.hour % 24) + 24) % 24; const d = ((to - now.hour) % 24 + 36) % 24 - 12; to = now.hour + d; }   /* go round the clock the short way */
      tween[k] = { a: now[k], b: to, t: 0, d: Math.max(0.0001, secs) }; }
    if (secs <= 0) sky.snap();
  },
  snap() { for (const k in tween) { now[k] = tween[k].b; delete tween[k]; } now.hour = ((now.hour % 24) + 24) % 24; wantSnap = true; if (sky.ready) apply(); },
  lightning(o) { if (sky.ready) strike(o || {}); }
};

/* ---------- colour through the day ----------
   zen, mid, hor: straight up, halfway, and the horizon away from the sun.
   sunH: the horizon under the sun. glow: the halo. sun: the light itself.
   lit, shade: the sunny and shadowed sides of a cloud. hs, hg: fill light from sky and ground.
   low, high: how the finished picture tints its shadows and highlights. */
const COLS = ['zen', 'mid', 'hor', 'sunH', 'glow', 'sun', 'lit', 'shade', 'hs', 'hg', 'low', 'high'];
const NUMS = ['si', 'hi', 'ei', 'exp', 'night', 'star', 'fn', 'ff', 'haze', 'sat', 'thr'];
const key = (o) => { const r = { h: o.h }; COLS.forEach(k => { const c = new T.Color(o[k]); if (k === 'low' || k === 'high') c.convertLinearToSRGB(); r[k] = [c.r, c.g, c.b]; }); NUMS.forEach(k => { r[k] = o[k]; }); return r; };
const NIGHT = { zen: '#071024', mid: '#0f2140', hor: '#24405a', sunH: '#2c4c66', glow: '#33557a', sun: '#a9c8ff', lit: '#7796c0', shade: '#16273f', hs: '#7a9fd6', hg: '#26323e', low: '#0a1a2c', high: '#e9f1ff', si: 1.25, hi: 0.62, ei: 1.5, exp: 1.32, night: 1, star: 1, fn: 60, ff: 1900, haze: 7, sat: 0.98, thr: 0.9 };
const KEYS = [
  Object.assign({ h: 0 }, NIGHT), Object.assign({ h: 5.2 }, NIGHT),
  { h: 6.15, zen: '#1c4a80', mid: '#6aa3c4', hor: '#b7cdd0', sunH: '#ffc98a', glow: '#ff9e4a', sun: '#ffbf80', lit: '#ffdcae', shade: '#5e7f9c', hs: '#8fb6d8', hg: '#6f6a58', low: '#0f2c3c', high: '#fff0dc', si: 1.2, hi: 0.5, ei: 0.95, exp: 1.05, night: 0.55, star: 0.15, fn: 40, ff: 1900, haze: 5.5, sat: 1.06, thr: 1.3 },
  { h: 7.0, zen: '#1f6fbe', mid: '#6db6e0', hor: '#cfe6e6', sunH: '#f6d08c', glow: '#ffc56a', sun: '#ffd89c', lit: '#fff3da', shade: '#86a9c8', hs: '#8cc4f0', hg: '#8f8a5c', low: '#0c3046', high: '#fff6e2', si: 4.3, hi: 0.45, ei: 0.85, exp: 1, night: 0.12, star: 0, fn: 50, ff: 2300, haze: 6, sat: 1.08, thr: 1.7 },
  { h: 9, zen: '#1c66bd', mid: '#4fa6e2', hor: '#c9e6ef', sunH: '#f4efd6', glow: '#ffe9c0', sun: '#fff0d6', lit: '#ffffff', shade: '#8fb0cc', hs: '#8cc6f4', hg: '#90905c', low: '#103247', high: '#fffaf0', si: 4.6, hi: 0.5, ei: 0.8, exp: 0.95, night: 0, star: 0, fn: 80, ff: 2700, haze: 7, sat: 1.06, thr: 1.9 },
  { h: 12.7, zen: '#1560bd', mid: '#3f9ce2', hor: '#c4e4f0', sunH: '#dff0f0', glow: '#fff4dc', sun: '#fff6e6', lit: '#ffffff', shade: '#8db1d0', hs: '#8accf8', hg: '#94945c', low: '#0f3044', high: '#fffdf6', si: 4.6, hi: 0.45, ei: 0.75, exp: 0.84, night: 0, star: 0, fn: 90, ff: 2800, haze: 8, sat: 1.06, thr: 2 },
  { h: 15.2, zen: '#1662b4', mid: '#48a0d8', hor: '#cbe6ea', sunH: '#ffe9c0', glow: '#ffe2ac', sun: '#ffeac6', lit: '#fffaf0', shade: '#86abc6', hs: '#86c8ee', hg: '#98905a', low: '#0d3345', high: '#fff8ea', si: 4.9, hi: 0.5, ei: 0.8, exp: 0.95, night: 0, star: 0, fn: 80, ff: 2700, haze: 7, sat: 1.07, thr: 1.9 },
  { h: 16.72, zen: '#14609c', mid: '#4fa6c4', hor: '#c8e2d8', sunH: '#ffc45c', glow: '#ffab45', sun: '#ffc882', lit: '#ffe6b8', shade: '#4a8fb4', hs: '#74bccb', hg: '#a5884c', low: '#07333d', high: '#fff7e8', si: 5.6, hi: 0.5, ei: 0.85, exp: 1, night: 0.1, star: 0, fn: 60, ff: 2500, haze: 6, sat: 1.1, thr: 1.8 },
  { h: 17.45, zen: '#14507e', mid: '#5f9fae', hor: '#c2d0b8', sunH: '#ffb44e', glow: '#ff9838', sun: '#ffa352', lit: '#ffdca4', shade: '#5b8494', hs: '#68a5b5', hg: '#9a7440', low: '#062c38', high: '#ffeccb', si: 4.6, hi: 0.5, ei: 0.9, exp: 1.05, night: 0.35, star: 0, fn: 50, ff: 2300, haze: 5, sat: 1.1, thr: 1.6 },
  { h: 17.95, zen: '#0f3658', mid: '#3f7c8a', hor: '#9db3a0', sunH: '#ffa83e', glow: '#ff8c2a', sun: '#ff9440', lit: '#ffc574', shade: '#3a6f86', hs: '#5c98aa', hg: '#7a5c3a', low: '#07293a', high: '#ffe8c4', si: 2.4, hi: 0.55, ei: 1, exp: 1.15, night: 0.7, star: 0.1, fn: 45, ff: 2100, haze: 4.2, sat: 1.08, thr: 1.3 },
  { h: 18.7, zen: '#0a1e38', mid: '#1f4a5e', hor: '#4a6f72', sunH: '#c87434', glow: '#a8501c', sun: '#7fa0c8', lit: '#a08a78', shade: '#28435a', hs: '#5480a0', hg: '#2c2c30', low: '#081f30', high: '#fff0da', si: 0.25, hi: 0.5, ei: 1.15, exp: 1.25, night: 0.92, star: 0.6, fn: 45, ff: 2000, haze: 5, sat: 1.04, thr: 1.1 },
  Object.assign({ h: 19.7 }, NIGHT), Object.assign({ h: 24 }, NIGHT)
].map(key);
/* A storm is green-black with a sick bright gap at the horizon. The eye is pearl. */
const STORM = key({ zen: '#1d2a2b', mid: '#31443f', hor: '#5f756b', sunH: '#8aa38c', glow: '#8ba083', sun: '#cfe0d2', lit: '#8fa097', shade: '#22302f', hs: '#8ea9a4', hg: '#3f4a40', low: '#0a2423', high: '#eef7ec', si: 0.55, hi: 0.7, ei: 1.25, exp: 1.42, night: 0.62, star: 0, fn: 4, ff: 1150, haze: 5, sat: 0.94, thr: 1.1 });
const EYE = key({ zen: '#7fbcd8', mid: '#a9cdd4', hor: '#94b4ba', sunH: '#b9cbc2', glow: '#ffe2b0', sun: '#ffedcc', lit: '#fff2da', shade: '#467085', hs: '#d6e8ea', hg: '#7f8a80', low: '#123440', high: '#fffaf0', si: 3.3, hi: 0.4, ei: 0.7, exp: 0.95, night: 0.18, star: 0, fn: 60, ff: 2000, haze: 6, sat: 0.96, thr: 1.9 });
const P = {}; COLS.forEach(k => { P[k] = [0, 0, 0]; });   /* the mixed palette for this moment */
const mixPal = (h) => {
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
  const a = KEYS[i], b = KEYS[i + 1], k = smooth(inv(a.h, b.h, h)), day = 1 - lerp(a.night, b.night, k), st = smooth(now.storm), ey = smooth(now.eye), dark = lerp(0.075, 1, smooth(day * 1.4));
  COLS.forEach(c => { for (let j = 0; j < 3; j++) { const s = STORM[c][j] * (c === 'low' || c === 'high' ? 1 : dark); P[c][j] = lerp(lerp(lerp(a[c][j], b[c][j], k), s, st), EYE[c][j], ey); } });
  NUMS.forEach(c => { P[c] = lerp(lerp(lerp(a[c], b[c], k), c === 'night' ? Math.max(STORM[c], lerp(a[c], b[c], k)) : STORM[c], st), EYE[c], ey); });
};

/* ---------- shared shader text ---------- */
/* Haze: the colour of far-away air in a given direction. The sky dome and the
   fog on every object both use it, so the horizon always joins up. */
const FOG = new Float32Array(24);
const HAZE = `
uniform vec4 ssmFog[6];
vec3 ssmHaze(vec3 d){
  vec2 h = d.xz/max(length(d.xz),1e-4);
  float m = dot(h, ssmFog[0].xz/max(length(ssmFog[0].xz),1e-4))*0.5+0.5;
  vec3 c = mix(ssmFog[1].rgb, ssmFog[2].rgb, pow(m, ssmFog[2].w));
  return mix(c, ssmFog[3].rgb, ssmFog[3].w*smoothstep(-0.45,0.8,dot(h, ssmFog[4].xy)));
}`;
/* Teach every built-in material the same haze, plus ground mist. */
(() => {
  const C = T.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogDir;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogDir = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;\n#endif';
  C.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogDir;\n #ifdef FOG_EXP2\n uniform float fogDensity;\n #else\n uniform float fogNear; uniform float fogFar;\n #endif\n' + HAZE + '\n#endif';
  C.fog_fragment = `#ifdef USE_FOG
    float fogDist = length( vFogDir );
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp( - fogDensity * fogDensity * fogDist * fogDist );
    #else
      float fogFactor = smoothstep( fogNear, fogFar, fogDist );
    #endif
    vec3 fogTone = fogColor;
    if ( ssmFog[0].w > 0.5 ) {
      vec3 fd = vFogDir / max( fogDist, 0.001 );
      fogTone = ssmHaze( fd );
      if ( ssmFog[1].w > 0.0 ) {
        float b = ssmFog[4].z, ky = fd.y * b;
        float od = exp( - clamp( cameraPosition.y, 0.0, 200.0 ) * b ) * ( abs( ky ) < 1e-5 ? fogDist : ( 1.0 - exp( clamp( - ky * fogDist, -60.0, 60.0 ) ) ) / ky );
        fogFactor = 1.0 - ( 1.0 - fogFactor ) * exp( - max( od, 0.0 ) * ssmFog[1].w );
      }
    }
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogTone, fogFactor );
  #endif`;
  T.UniformsLib.fog.ssmFog = { value: FOG };
  for (const k in T.ShaderLib) if (T.ShaderLib[k].uniforms && T.ShaderLib[k].uniforms.fogColor) T.ShaderLib[k].uniforms.ssmFog = { value: FOG };
  /* Shadows in two sizes: a sharp map around the player, redrawn every frame, and
     one map of the whole city redrawn once in a while. This picks between them. */
  /* The library looks at the map five times for each dot, for a soft edge. LOW and phones look once. */
  const look = (i) => SSM.quality.bloom ? `getShadow( directionalShadowMap[ ${i} ], directionalLightShadows[ ${i} ].shadowMapSize, directionalLightShadows[ ${i} ].shadowIntensity, directionalLightShadows[ ${i} ].shadowBias, directionalLightShadows[ ${i} ].shadowRadius, vDirectionalShadowCoord[ ${i} ] )` : `ssmLook( directionalShadowMap[ ${i} ], directionalLightShadows[ ${i} ].shadowIntensity, directionalLightShadows[ ${i} ].shadowBias, vDirectionalShadowCoord[ ${i} ] )`;
  C.shadowmap_pars_fragment += `
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
    float ssmLook( sampler2DShadow m, float k, float b, vec4 c ) { vec3 p = c.xyz / c.w; p.z += b; if ( p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0 ) return 1.0; return mix( 1.0, texture( m, p ), k ); }
    float ssmSunShadow() {
      vec2 e = abs( vDirectionalShadowCoord[ 0 ].xy - 0.5 ) * 2.0; float w = smoothstep( 0.86, 0.98, max( e.x, e.y ) ), s = 1.0;
      if ( w < 1.0 ) s = ${look(0)};
      if ( w > 0.0 ) s = mix( s, ${look(1)}, w );
      return s;
    }
  #endif`;
  const f = C.lights_fragment_begin, a = f.indexOf('directionalLightShadow = directionalLightShadows[ i ];'), l0 = f.lastIndexOf('#if defined( USE_SHADOWMAP )', a), re = f.indexOf('RE_Direct(', a), end = f.indexOf(';', re) + 1;
  if (a > 0 && l0 > 0 && re > 0) C.lights_fragment_begin = f.slice(0, l0) + `#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1 && UNROLLED_LOOP_INDEX == 0
      directLight.color *= receiveShadow ? ssmSunShadow() : 1.0;
    #elif defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1 && UNROLLED_LOOP_INDEX == 1
      directLight.color *= 0.0;
    #el` + f.slice(l0 + 1, re) + f.slice(re, end) + f.slice(end);
})();

const VERT_FULL = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.0,1.0); }';
/* The noise both clouds and walls are carved from. Everything tiles. */
const NOISE = `
uint hu(uvec3 p){ p = p*uvec3(1597334677u,3812015801u,2798796415u); uint n = p.x^p.y^p.z; n = n*1597334677u; n ^= n>>15; n*=2246822519u; n^=n>>13; return n; }
vec3 h33(ivec3 p){ uint n = hu(uvec3(p+4096)); return vec3(float(n&1023u),float((n>>10)&1023u),float((n>>20)&1023u))/1023.0; }
float grad(ivec3 c, vec3 f, ivec3 P){ return dot(h33(((c%P)+P)%P)*2.0-1.0, f); }
float perlin(vec3 p, ivec3 P){ ivec3 i=ivec3(floor(p)); vec3 f=fract(p), u=f*f*f*(f*(f*6.0-15.0)+10.0);
  return mix(mix(mix(grad(i,f,P),grad(i+ivec3(1,0,0),f-vec3(1,0,0),P),u.x),mix(grad(i+ivec3(0,1,0),f-vec3(0,1,0),P),grad(i+ivec3(1,1,0),f-vec3(1,1,0),P),u.x),u.y),
             mix(mix(grad(i+ivec3(0,0,1),f-vec3(0,0,1),P),grad(i+ivec3(1,0,1),f-vec3(1,0,1),P),u.x),mix(grad(i+ivec3(0,1,1),f-vec3(0,1,1),P),grad(i+ivec3(1,1,1),f-vec3(1,1,1),P),u.x),u.y),u.z); }
float worley(vec3 p, int P){ ivec3 i=ivec3(floor(p)); vec3 f=fract(p); float m=1.0; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ ivec3 o=ivec3(x,y,z); vec3 r=vec3(o)+h33((((i+o)%P)+P)%P)-f; m=min(m,dot(r,r)); } return 1.0-clamp(sqrt(m),0.0,1.0); }
`;
/* One 512 x 512 sheet: r broad shapes, g cauliflower lumps, b wispy streaks, a fine grain. */
const FRAG_N2 = NOISE + `varying vec2 vUv;
float pt(vec2 p,int F,int oct,float z){ float a=0.0,w=0.5; for(int i=0;i<oct;i++){ a+=w*perlin(vec3(p*float(F),z+0.37),ivec3(F)); w*=0.5; F*=2; } return a; }
void main(){ vec2 p=vUv;
  float r=pt(p,4,5,1.0)*1.05+0.5;
  float g=worley(vec3(p*7.0,0.4),7)*0.52+worley(vec3(p*15.0,3.4),15)*0.28+worley(vec3(p*31.0,1.4),31)*0.14+worley(vec3(p*63.0,1.4),63)*0.06;
  vec2 w=vec2(pt(p,3,3,5.0),pt(p,3,3,9.0)); vec2 q=p+w*0.16; float b=pt(q,3,1,2.0); float s=0.0,a=0.5; int F=3; for(int i=0;i<5;i++){ vec2 z=vec2(q.x*float(F),q.y*float(F*5)); s+=a*perlin(vec3(z,1.7+float(i)),ivec3(F,F*5,64)); a*=0.55; F*=2; }
  float t=pt(p,24,4,3.0)*1.1+0.5;
  gl_FragColor=vec4(clamp(r,0.0,1.0),clamp(g*1.35-0.12,0.0,1.0),clamp(s*1.2+0.5+b*0.1,0.0,1.0),clamp(t,0.0,1.0)); }`;
/* A 64-cube of noise: r big billows, g small ones, b smooth. */
const FRAG_N3 = NOISE + `varying vec2 vUv; uniform float uZ;
void main(){ vec3 p=vec3(vUv,uZ);
  float w1=worley(p*4.0,4)*0.6+worley(p*8.0,8)*0.28+worley(p*16.0,16)*0.12, w2=worley(p*7.0,7)*0.55+worley(p*14.0,14)*0.3+worley(p*28.0,28)*0.15;
  float pr=perlin(p*4.0,ivec3(4))*0.6+perlin(p*8.0,ivec3(8))*0.3+perlin(p*16.0,ivec3(16))*0.12+0.5;
  float r=clamp((w1-0.18)/0.72,0.0,1.0); r=mix(r,clamp(pr*0.5+r*0.65,0.0,1.0),0.45);
  gl_FragColor=vec4(r,clamp((w2-0.18)/0.7,0.0,1.0),clamp(pr,0.0,1.0),1.0); }`;

/* ---------- the cloud panorama ----------
   Across: the compass. Up: height above the horizon, with most of the detail low
   down where the camera looks. Output: r sunlight reaching us, g light from the
   sky, b haze in front, a how solid. Distances are in kilometres. */
const PANO_MAP = 'const float PV=1.55; float panoV(float el){ return pow(clamp(el/1.5707963,0.0,1.0),1.0/PV); } float panoEl(float v){ return pow(v,PV)*1.5707963; }\n';
const FRAG_PANO = `precision highp sampler3D;
varying vec2 vUv; uniform sampler3D tV; uniform sampler2D tN; uniform vec3 uL; uniform vec4 uCl; uniform vec4 uDrift;
${PANO_MAP}
const float B0=1.05, B1=2.9;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }
float gN;   /* how far the lump we just hit sticks out: creases are darker */
/* Fair-weather cumulus: flat bottoms, heaped tops. */
float cover(vec2 q){ q+=uDrift.xy; float a=textureLod(tN,q*0.031,2.0).r, b=textureLod(tN,q.yx*0.087+0.31,3.6).r; float f=a*0.50+b*0.50; float e=0.78-uCl.x*0.44; return smoothstep(e,e+0.17,f); }
float cumulus(vec3 p, float c, bool fine){
  float h=(p.y-B0)/(B1-B0); if(h<0.0||h>1.0||c<=0.0) return 0.0;
  vec3 q=p; q.xz+=uDrift.xy; vec3 n=textureLod(tV,q*0.47+vec3(0.0,uDrift.z*0.02,0.0),0.0).rgb;
  gN=n.r; float top=0.20+0.80*c; float d=c*1.15-pow(h/top,1.6)*0.66; d*=smoothstep(0.0,0.07,h);
  d+=(n.r-0.66)*0.85*smoothstep(0.0,0.35,c); if(fine) d-=(1.0-textureLod(tV,q*1.35+0.2,0.0).g)*0.24;
  return clamp(d*2.6,0.0,1.0);
}
/* Afternoon thunderheads, 13 to 24 km off: a fat stem with shoulders, bulges, and an anvil on the big ones. */
uniform vec4 uTow[7]; /* x, z, radius, height */
float tower(vec3 p, vec4 w, float fine){
  float h=(p.y-0.9)/(w.w-0.9); if(h<0.0||h>1.02) return 0.0;
  float anv=smoothstep(8.6,11.5,w.w), sd=sign(sin(w.x*3.7)); vec2 c=p.xz-w.xy; vec2 c1=c-vec2(1.1,-0.4)*h*h*w.z*0.40; float R=mix(0.88,mix(0.54,0.78,anv),smoothstep(0.0,0.66,h))+anv*0.72*smoothstep(0.66,0.97,h);
  float body=(R-length(c1)/w.z)*step(h,1.0); float h2=h/0.66, h3=h/0.44, h4=h/0.27;                                   /* the main stem, then three shorter ones leaning on it */
  body=max(body,(0.60*sqrt(max(0.0,1.0-h2*h2*h2))-length(c-vec2(0.35,0.80)*sd*w.z*0.85)/w.z)); body=max(body,(0.62*sqrt(max(0.0,1.0-h3*h3*h3))-length(c-vec2(-0.45,-0.95)*sd*w.z*0.95)/w.z)); body=max(body,(0.66*sqrt(max(0.0,1.0-h4*h4*h4))-length(c-vec2(-0.2,1.7)*sd*w.z*0.95)/w.z));
  if(body<-0.52) return (body+0.50)*w.z;   /* nowhere near: a negative answer says how far away, in kilometres */
  vec3 q=p; q.xz+=uDrift.xy*0.25; q.y-=uDrift.z*0.015; float flat_=anv*smoothstep(0.76,0.9,h); float n=textureLod(tV,q*0.115+w.x*0.13,0.0).r, n2=textureLod(tV,q*0.31+0.4,0.0).r; gN=n*0.5+n2*0.5;
  float d=body*1.25+(n-0.58)*mix(1.45,0.85,flat_); d=min(d,(1.0-h)*mix(4.5,6.0,anv)); d*=smoothstep(0.0,0.03,h);
  d-=(1.0-n2)*mix(0.42,0.20,flat_); if(fine>0.5) d-=(1.0-textureLod(tV,q*0.86,0.0).g)*0.17;
  return clamp(d*3.4,0.0,1.0);
}
void main(){
  float az=(vUv.x-0.5)*6.2831853, el=panoEl(vUv.y); vec3 d=vec3(cos(az)*cos(el),sin(el),sin(az)*cos(el)); float jit=ign(gl_FragCoord.xy);
  float T=1.0, L=0.0, G=0.0, H=0.0;
  /* near layer: stride until something is there, then step back and go carefully */
  if(uCl.x>0.005 && d.y>0.03){ float t0=B0/d.y, t1=min(B1/d.y, t0+22.0), t=t0; float vis=1.0-smoothstep(20.0,34.0,t0);
    if(vis>0.0){ float big=max(0.10,(t1-t0)/54.0), small=max(0.045,big*0.36), st=big; int miss=0; t+=big*jit*0.6;
      for(int i=0;i<88;i++){ if(t>t1||T<0.02) break; vec3 p=d*t; float c=cover(p.xz); if(c<=0.0){ st=big; miss=0; t+=big*1.5; continue; }
        float n=cumulus(p,c,true); float cr=smoothstep(0.42,0.86,gN); if(n>0.0){ if(st>small*1.5){ t-=st*(0.75+0.2*jit); st=small; miss=0; continue; } miss=0; float s=0.0; for(int k=0;k<4;k++){ float l=k==0?0.07:k==1?0.20:k==2?0.46:0.95; vec3 q=p+uL*l; s+=cumulus(q,cover(q.xz),k<1)*(k==0?0.09:k==1?0.18:k==2?0.36:0.6); }
          float sun=exp(-s*4.2)*0.82+exp(-s*0.8)*0.18; float a=1.0-exp(-n*small*15.0*vis), h=(p.y-B0)/(B1-B0); float hz=1.0-exp(-t*0.030);
          L+=T*a*sun*(0.42+0.58*cr); G+=T*a*(0.25+0.75*h)*(0.45+0.55*cr); H+=T*a*hz; T*=1.0-a; } else if(st<big){ miss++; if(miss>4) st=big; }
        t+=st; } } }
  /* towers */
  if(uCl.z>0.0 && el<0.75) for(int w=0;w<7;w++){ vec4 W=uTow[w]; W.w=0.9+(W.w-0.9)*uCl.z; vec2 dn=d.xz/max(length(d.xz),1e-4); float along=dot(W.xy,dn), off=length(W.xy-dn*along), ext=W.z*2.5; if(along<0.0||off>ext) continue;
      float hc=sqrt(ext*ext-off*off), ch=cos(el), t0=(along-hc)/ch, t1=min((along+hc)/ch,(W.w+0.2)/max(d.y,0.001)); if(t1<=t0||T<0.03) continue; float big=0.42, small=0.10, st=big, t=t0+big*jit*0.5; int miss=0;
      for(int i=0;i<64;i++){ if(T<0.02||t>t1) break; vec3 p=d*t; float n=tower(p,W,1.0); float cr=smoothstep(0.40,0.84,gN); if(n<0.0){ t+=max(big,-n*0.8); st=big; miss=0; continue; } if(n>0.0){ if(st>small*1.5){ t-=st*(0.75+0.2*jit); st=small; continue; } miss=0; float s=0.0; for(int k=0;k<4;k++){ float l=k==0?0.18:k==1?0.55:k==2?1.3:2.7; s+=max(tower(p+uL*l,W,k==0?1.0:0.0),0.0)*(k==0?0.28:k==1?0.55:k==2?1.0:1.6); }
          float sun=exp(-s*2.3)*0.84+exp(-s*0.45)*0.16; float a=1.0-exp(-n*small*9.0), h=(p.y-0.9)/(W.w-0.9), hz=1.0-exp(-t*0.026)*(0.80+0.20*smoothstep(0.0,0.30,h));
          L+=T*a*sun*(0.36+0.64*cr); G+=T*a*(0.28+0.72*h)*(0.45+0.55*cr); H+=T*a*hz; T*=1.0-a; } else if(st<big){ miss++; if(miss>5){ st=big; miss=0; } }
        t+=st; } }
  gl_FragColor=vec4(L,G,H,1.0-T);
}`;

/* ---------- the sky dome ---------- */
const VERT_DOME = 'varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0); gl_Position=p.xyww; gl_Position.z*=0.999999; }';
const FRAG_DOME = `
varying vec3 vDir; uniform sampler2D tA,tB,tN; uniform float uMix,uT,uEnv,uHazeK,uStars,uBow,uPower,uSpin;
uniform vec3 uSun,uMoon,uZen,uMid,uGlow,uLit,uShade,uGround,uDisc,uFlashC,uKey; uniform vec4 uW; /* storm, wall, eye, clouds */ uniform vec4 uBolt; uniform vec4 uDrift; uniform vec2 uCirr;
${HAZE}
${PANO_MAP}
float h31(vec3 p){ p=fract(p*0.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
/* The hurricane. One function draws it from outside (sgn 1) and from inside the eye (sgn -1):
   a barrel of cloud, stacked in turning tiers, its surface pushed in and out by noise and then lit. */
float wallNoise(float a, float h, float eye){ float u=a*0.954929; /* six tiles round the barrel */
  vec4 b0=textureLod(tN,vec2(u*0.5*(2.0-eye)-uSpin*0.55+h*0.045,h*0.105),0.0), b1=textureLod(tN,vec2(u*(2.0-eye)-uSpin*1.15-h*0.05,h*0.21+0.3),0.0);
  float x=h*mix(0.50,0.62,eye)+b0.r*mix(1.3,1.9,eye)+b1.r*0.35+(1.0-eye)*a*1.4;   /* tiers: seats in a stadium from inside, stacked plates from outside */
  return b0.r*0.52+b1.g*0.26+b1.r*0.16+mix(0.13,0.085,eye)*(sin(x*6.2832)+0.35*sin(x*12.566))+0.02; }
float hull(float h, float R0, float R1, float eye){ return mix(R0,R1,eye>0.5?h*sqrt(max(h,0.0)):h*h*h); }
vec4 hurricane(vec3 d, vec2 C, float R0, float R1, float H, float amp, float sgn, vec3 lo, vec3 hi, vec3 key, vec3 ld){
  float in_=sgn<0.0?1.0:0.0, sd=max(length(d.xz),0.02); vec2 dn=d.xz/sd; float b=dot(dn,C), cc=dot(C,C), t, f, pf=1e3, hit=0.0;
  /* first the smooth barrel, with no texture look-ups */
  float Rm=R1+amp, D=b*b-cc+Rm*Rm; if(D<=0.0) return vec4(0.0); D=sqrt(D); float s0=max(b-D,0.0), s1=sgn>0.0?b:b+D; if(sgn>0.0&&b<0.0) s1=D+b; float slope=d.y/sd, ds=(s1-s0)/18.0, s=s0;
  for(int i=0;i<19;i++){ float h=slope*s/H; if(h>1.04) break; f=(length(dn*s-C)-hull(h,R0,R1,in_)-amp*sgn)*sgn; if(f<0.0){ s-=ds*clamp(-f/(pf-f+1e-4),0.0,1.0); hit=1.0; break; } pf=f; s+=ds; }
  if(hit<0.5) return vec4(0.0);
  /* then feel for the bumps */
  vec2 q=dn*s-C; float inc=max(abs(dot(normalize(q),dn)),0.30), st=amp*2.0/6.0/inc, best=9.0, F=0.0, ang=0.0, y=0.0; pf=amp; hit=0.0;
  for(int i=0;i<8;i++){ y=slope*s; q=dn*s-C; ang=atan(q.y,q.x); F=wallNoise(ang,y,in_); f=(length(q)-hull(y/H,R0,R1,in_)-(F-0.5)*amp*2.0*sgn*(0.35+0.65*smoothstep(0.0,0.2,y/H)))*sgn; best=min(best,f); if(f<0.0){ s-=st*clamp(-f/(pf-f+1e-4),0.0,1.0); hit=1.0; break; } pf=f; s+=st; }
  float soft=hit>0.5?1.0:smoothstep(amp*0.55,0.0,best); if(soft<=0.0) return vec4(0.0);
  y=slope*s; q=dn*s-C; ang=atan(q.y,q.x); F=wallNoise(ang,y,in_); float rl=length(q), e=0.34/rl, h=y/H; float Fa=wallNoise(ang+e,y,in_), Fh=wallNoise(ang,y+0.22,in_); vec3 nr=vec3(q.x,0.0,q.y)/rl*sgn, tn=vec3(-q.y,0.0,q.x)/rl;
  vec3 n=normalize(nr-vec3(0,1,0)*((Fh-F)*amp*2.0/0.22*0.85+(1.0-in_)*0.9*h*h)+vec3(0,0.10,0)-tn*((Fa-F)*amp*2.0/0.34*0.85));
  float occ=smoothstep(0.15,0.85,F), fine=textureLod(tN,vec2(ang*2.8648-uSpin*4.0,y*0.6),0.0).g;
  float ndl=clamp(dot(n,ld)*0.62+0.38,0.0,1.0); vec3 col=mix(lo,hi,clamp(h*0.75+occ*0.35-0.12+n.y*0.20,0.0,1.0))*(0.42+0.58*occ)*(0.86+0.28*fine)+key*ndl*ndl*(0.25+0.75*occ)*smoothstep(-0.05,0.9,h+occ*0.25);
  return vec4(col,soft*(1.0-smoothstep(0.80,0.985,h+(F-0.5)*0.22))); }
void main(){
  vec3 d=normalize(vDir); float e=max(d.y,0.0), mu=dot(d,uSun); vec3 hz=ssmHaze(d);
  /* air */
  vec3 col=mix(uMid,uZen,smoothstep(0.0,0.85,pow(e,0.62))); float low=exp(-e*uHazeK), warm=dot(uGlow,vec3(0.4,0.3,0.0))-uGlow.b*0.7; col=mix(col,hz,low)+vec3(-0.02,0.10,0.06)*low*(1.0-low)*max(warm,0.0)*(0.5+0.5*mu)*2.0;
  float g=max(mu,0.0), vis=1.0-uW.x*0.9; vec3 halo=uGlow*(pow(g,5.0)*0.10+pow(g,26.0)*0.20+pow(g,220.0)*0.55+pow(g,1500.0)*2.2)*vis; float gw=(pow(g,7.0)*0.52+pow(g,40.0)*0.30)*vis; col=mix(col,ssmFog[2].rgb*1.08,gw)+vec3(0.05,0.13,0.06)*gw*(1.0-gw)*max(warm,0.0)*2.0+halo*0.9;   /* gold passes through pale green on its way to blue, never through mauve */
  if(d.y>-0.09){
    /* stars and moon */
    if(uStars>0.01){ vec3 p=d*150.0; vec3 ip=floor(p); float h=h31(ip); if(h>0.9965){ vec3 f=fract(p)-0.5; float tw=0.7+0.3*sin(uT*3.0+h*9000.0); col+=vec3(0.85,0.92,1.0)*uStars*tw*smoothstep(0.32,0.0,length(f))*(0.5+6.0*fract(h*7919.0)*fract(h*7919.0))*smoothstep(0.02,0.3,d.y); }
      vec3 m=normalize(vec3(0.35,0.8,-0.5)); float mw=exp(-pow(dot(d,m)*3.2,2.0)); col+=uStars*mw*vec3(0.05,0.07,0.11)*textureLod(tN,d.xz*0.8+d.y,1.0).r;
      float mm=dot(d,uMoon); float md=smoothstep(0.99955,0.99968,mm); col=mix(col,vec3(2.6,2.7,2.6)*(0.62+0.5*textureLod(tN,(d.xy-uMoon.xy)*7.0,0.0).r),md*uStars); col+=vec3(0.30,0.42,0.6)*uStars*(pow(max(mm,0.0),420.0)*0.6+pow(max(mm,0.0),24.0)*0.16); }
    /* high, thin ice cloud */
    vec2 cp=d.xz/(d.y+0.12); vec2 cq=vec2(cp.x*0.83+cp.y*0.56,-cp.x*0.56+cp.y*0.83); float ci=texture2D(tN,cq*vec2(0.10,0.17)+uCirr).b, c2=texture2D(tN,cq.yx*0.060+uCirr*0.6).r, c3=texture2D(tN,cq*vec2(0.31,0.55)+uCirr).b; float cv=smoothstep(0.56,1.02,ci*0.60+c2*0.46+(c3-0.5)*0.30)*smoothstep(0.03,0.30,d.y)*(1.0-uW.x);
    col=mix(col,mix(uMid,uLit,0.72)*(0.95+0.9*pow(g,6.0)),cv*0.44);
    /* the sun itself */
    if(uEnv<0.5){ col+=uDisc*(smoothstep(0.99976,0.99988,mu)+pow(g,6000.0)*0.10); }
    /* the cloud panorama, with its edges sharpened by finer noise */
    float az=atan(d.z,d.x), el=asin(clamp(d.y,0.0,1.0)); vec2 uv=vec2(az/6.2831853+0.5,panoV(el)); vec2 fu=vec2(az*3.8197,el*4.2); vec4 fn=textureLod(tN,fu,0.0), f2=textureLod(tN,fu*2.7+0.4,0.0);
    uv+=(vec2(fn.g,fn.r)-0.5)*vec2(0.0010,0.0016); vec4 cl=mix(texture2D(tA,uv),texture2D(tB,uv),uMix);
    if(cl.a>0.003){ float a=cl.a, k=a*(1.0-a)*4.0; vec3 q=cl.rgb/a; float er=(fn.g*0.72+f2.g*0.28-0.5); a=clamp(a+er*0.50*k,0.0,1.0); a=smoothstep(0.10,0.80,a);
      float li=smoothstep(0.0,0.95,q.r)*(0.95+0.30*er); float rim=pow(g,7.0)*smoothstep(1.0,0.35,cl.a)*2.6; vec3 cc=uLit*(li*1.42+rim)+mix(uShade*0.40,uShade*0.95,q.g); cc=mix(cc,hz+halo*0.4,clamp(q.b*0.78,0.0,1.0)); col=mix(col,cc,a); }
    /* rainbow, opposite the sun */
    if(uBow>0.01){ float an=degrees(acos(clamp(-mu,-1.0,1.0))); float x=(an-40.4)/2.1; if(x>-1.5&&x<2.5){ vec3 b=clamp(vec3(smoothstep(0.55,1.0,x)*smoothstep(1.35,1.0,x),smoothstep(0.2,0.6,x)*smoothstep(1.0,0.62,x),smoothstep(-0.2,0.18,x)*smoothstep(0.62,0.25,x)),0.0,1.0); b.r+=0.5*smoothstep(-0.25,-0.05,x)*smoothstep(0.15,0.0,x); col+=b*vec3(1.35,0.80,0.85)*uBow*0.30*smoothstep(0.0,0.10,d.y)*smoothstep(0.75,0.15,d.y); } col+=uBow*0.035*smoothstep(41.5,36.0,an)*uLit; }
    /* storm ceiling */
    if(uW.x>0.01){ float st=smoothstep(0.0,0.85,uW.x); vec2 p=d.xz/(d.y+0.055)*0.62; vec2 fl=uDrift.xy*0.10; float w1=texture2D(tN,p*0.10+fl*0.5).r; vec4 n1=texture2D(tN,p*0.17+fl+w1*0.24), n2=texture2D(tN,p*0.43+fl*1.7-n1.rg*0.20);
      float lump=n1.g*0.62+n2.g*0.38, thick=n1.r*0.62+n2.r*0.38; vec3 dk=uShade*0.50, lt=mix(uMid,uLit,0.30)*1.02; float k=smoothstep(0.30,0.78,thick)*0.75+lump*0.35; vec3 cc=mix(lt,dk,clamp(k,0.0,1.0)); cc*=0.72+0.62*lump; cc=mix(cc,hz,exp(-e*9.0)*0.86);
      float al=mix(smoothstep(0.62-st*0.75,0.86-st*0.55,thick+lump*0.2),1.0,smoothstep(0.55,0.95,uW.x)); col=mix(col,cc,al*st);
      /* shelf cloud: a long ragged lip rolling in from the west, bright rain-light under it */
      vec2 hd=d.xz/max(length(d.xz),1e-4); float fw=dot(hd,normalize(vec2(-1.0,0.28))); float sh=smoothstep(0.42,1.0,uW.x)*(1.0-smoothstep(0.02,0.35,uW.y)); if(sh>0.01&&fw>-0.35){ float az2=az+uT*0.004; vec4 s1=textureLod(tN,vec2(az2*0.9549*0.5,el*0.9),0.0), s2=textureLod(tN,vec2(az2*1.9099,el*3.0+0.3),0.0);
        float lip=0.075+0.135*smoothstep(0.1,1.0,fw)+(s1.r-0.5)*0.05+(s2.g-0.5)*0.022, x=(el-lip)/0.24; float bands=textureLod(tN,vec2(az2*0.4775+x*0.05,x*0.95+s1.r*0.28),0.0).b, fr=textureLod(tN,vec2(az2*3.8197,x*2.0),0.0).g;
        float in_=smoothstep(0.0,0.035,x), up=1.0-smoothstep(0.55,1.15,x); vec3 sc=mix(uShade*0.30,uShade*1.25+uMid*0.35,smoothstep(0.0,0.75,x+(bands-0.5)*0.75+(fr-0.5)*0.35))*(0.74+0.52*bands)*(0.70+0.60*fr); sc+=uLit*0.16*smoothstep(0.10,0.0,x)*in_*fr; sc=mix(sc,hz*0.6,0.10);
        float m=sh*smoothstep(-0.35,0.25,fw); col=mix(col,sc,in_*up*m); float gap=smoothstep(0.02,-0.05,x)*m; float rn=textureLod(tN,vec2(az2*4.7746+el*1.1,el*0.35),0.0).b; col=mix(col,ssmFog[2].rgb*vec3(0.76,0.78,0.72)*(uEnv>0.5?0.7:1.0)*(0.95+0.62*(rn-0.5)+0.35*(s1.r-0.5))*mix(0.60,1.30,smoothstep(0.0,lip,el)),gap*0.88); } }
  }
  /* the hurricane wall, from outside */
  if(uW.y>0.005 && d.y>-0.01){ float k=uW.y, gap=mix(30.0,0.9,pow(k,0.55)), R=mix(17.0,21.0,k); vec3 lo=mix(uShade*0.34,uMid*0.16,0.4), hi=mix(uShade*1.15,uLit*0.62,0.40+0.25*k); vec2 C=vec2(-(gap+R+1.4),1.5+3.0*(1.0-k)); vec4 w=hurricane(vec3(d.x,max(d.y,0.0),d.z),C,R,R*1.24+3.0,10.0,1.5,1.0,lo,hi,uKey*0.62,normalize(uSun+vec3(0.35,0.55,0.0)));
    float near_=exp(-gap*0.03); vec3 wc=mix(hz,w.rgb,mix(0.45,1.0,near_)); float bs=textureLod(tN,vec2(az_(d)*1.9099-uSpin*3.0,d.y*0.8),0.0).b;   /* spray and rain torn up along its foot */
    float sk=1.0-smoothstep(0.0,mix(0.05,0.17,k),d.y+(bs-0.5)*0.09); wc=mix(wc,mix(hz*1.15,uLit*0.45,0.25)*(0.72+0.56*bs),sk*0.80); col=mix(col,wc,w.a*smoothstep(0.0,0.06,k)); }
  /* inside the eye */
  if(uW.z>0.005){ vec3 dd=vec3(d.x,max(d.y,0.0),d.z); vec4 w=hurricane(dd,vec2(-1.6,-1.1),6.0,9.9,6.6,1.0,-1.0,uShade*0.42,uShade*0.85+uMid*0.22,uKey*0.95,normalize(vec3(-d.x*0.75+uSun.x*0.5,0.95,-d.z*0.75+uSun.z*0.5))); vec3 open=mix(uMid*1.18+uGlow*0.10,uZen*0.92,smoothstep(0.42,0.98,d.y)); vec2 sp=d.xz/(d.y+0.35); float ra=length(sp), aa=az_(d); float v=textureLod(tN,vec2(aa*0.95493+ra*0.9-uSpin*0.8,ra*0.42),0.0).b, v2=textureLod(tN,vec2(aa*0.47746+ra*0.5-uSpin*0.5,ra*0.8+0.4),0.0).r;   /* thin veils wound round the opening, and the sun soaking through them */
    float em=max(dot(d,normalize(vec3(-0.34,0.88,0.30))),0.0); open+=uGlow*(0.55*pow(em,14.0)+1.5*pow(em,160.0)); open=mix(open,uLit*1.05,smoothstep(0.42,0.86,v*0.6+v2*0.4)*0.62);
    vec3 wc=mix(w.rgb,hz,0.10+0.42*exp(-e*11.0)); wc+=uGlow*0.34*smoothstep(0.28,0.60,e)*smoothstep(0.28,0.60,e); vec3 ec=mix(open,wc,w.a); col=mix(col,ec,smoothstep(0.0,0.7,uW.z)); }
  /* lightning inside the cloud */
  if(uBolt.w>0.001){ float a=max(dot(d,uBolt.xyz),0.0); float tx=0.45+0.9*textureLod(tN,vec2(az_(d)*1.9099,d.y*1.6),0.0).g; col+=uFlashC*uBolt.w*(pow(a,70.0)*1.1+pow(a,10.0)*0.42+0.04)*tx*smoothstep(-0.02,0.05,d.y); }
  /* below the horizon: haze, or the ground when we photograph reflections */
  float dn=smoothstep(0.0,-0.09,d.y); col=mix(col,mix(hz,uEnv>0.5?uGround:hz*0.82,uEnv>0.5?smoothstep(-0.01,-0.22,d.y):1.0),dn);
  gl_FragColor=vec4(min(max(col,vec3(0.0)),vec3(uEnv>0.5?14.0:60.0)),1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`.replace('void main(){', 'float az_(vec3 d){ return atan(d.z,d.x); }\nvoid main(){');

/* ---------- drawing a full-screen shader into a target ---------- */
const quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadScene = new T.Scene(); let quadMesh = null;
const drawQuad = (mat, target, layer = 0) => { const r = SSM.renderer; if (!quadMesh) { quadMesh = new T.Mesh(new T.PlaneGeometry(2, 2), mat); quadMesh.frustumCulled = false; quadScene.add(quadMesh); }
  quadMesh.material = mat; const old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; r.setRenderTarget(target, layer); r.render(quadScene, quadCam); r.setRenderTarget(old); r.autoClear = ac; };
const shader = (frag, uniforms, o) => new T.ShaderMaterial(Object.assign({ vertexShader: VERT_FULL, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false }, o));

/* ---------- the pieces ---------- */
let U, Uenv, dome, envScene, cubeRT, cubeCam, pmrem, pmTarget = null, panoMat, panos = [], slice = 0, SLICES = 48, hemi, sun, far, drift = { x: 3.1, z: 7.4, y: 0 }, spin = 0, cirr = 0;
let envDue = true, envAt = -9, farDue = true, farAt = -9, frames = 0;
const TOWERS = [[15.5, 5.0, 3.5, 10.6], [18.5, -9.5, 3.4, 7.6], [6.5, -18.0, 3.6, 11.4], [-12.5, -17.5, 3.0, 6.6], [6.5, 18.5, 3.3, 8.6], [-9.5, 19.5, 2.8, 6.4], [22.0, 17.0, 4.2, 12.4]];
const c3 = (a, k = 1) => new T.Vector3(a[0] * k, a[1] * k, a[2] * k), put3 = (v, a, k = 1) => v.set(a[0] * k, a[1] * k, a[2] * k);
const qInv = new T.Quaternion(), v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), q1 = new T.Quaternion(), e1 = new T.Euler(), m1 = new T.Matrix4(), one = new T.Vector3(1, 1, 1);
const keyDir = new T.Vector3(0, 1, 0), realSun = new T.Vector3(), moon = new T.Vector3(0.44, 0.66, 0.61).normalize();
/* The sun's path: up in the east, over to the south, down in the west, turned a little so streets get slanting light. */
const sunAt = (h, out) => { const t = (h - 6) / 12 * Math.PI, x = Math.cos(t), s = Math.sin(t), y = s * 0.883, z = s * 0.469, r = 0.42; return out.set(x * Math.cos(r), y, z + Math.sin(r) * -x).normalize(); };

/* The one shadow-casting light is the sun by day, the moon by night, and the opening overhead in the eye. Where is it, at this hour and in this weather? */
const lightAt = (hour, storm, eye, out) => { sunAt(((hour % 24) + 24) % 24, out); const byMoon = out.y < -0.055; if (byMoon) out.copy(moon); else if (out.y < 0.05) { out.y = 0.05; out.normalize(); }
  const soft = Math.max(smooth(eye), byMoon ? 0 : smooth(storm)); if (soft > 0) { v1.set(-0.3, 0.92, 0.26).normalize(); out.lerp(v1, soft).normalize(); } return out; };
/* And where will it be once the weather has finished changing? */
const goal = new T.Vector3(), later = (k) => tween[k] ? tween[k].b : now[k];

/* Turn the numbers into colours, light and uniforms. Safe to call at any time. */
const apply = () => {
  const n = now, q = SSM.quality; mixPal(((n.hour % 24) + 24) % 24);
  const ey = smooth(n.eye), st = smooth(n.storm);
  sunAt(n.hour, realSun); const up = realSun.y;
  /* The light fades out before it changes hands between sun and moon. */
  const byMoon = up < -0.055, hand = byMoon ? smooth(inv(-0.055, -0.3, up)) : smooth(inv(-0.045, 0.03, up)), soft = Math.max(ey, byMoon ? 0 : st); lightAt(n.hour, n.storm, n.eye, keyDir);
  sky.sunDir.copy(keyDir); const fl = sky.flash * sky.flashScale;
  sun.color.setRGB(...P.sun); sun.intensity = P.si * lerp(hand, 1, soft) * (1 - 0.55 * smooth(n.wall) * (1 - st)); far.color.copy(sun.color); far.intensity = sun.intensity; sun.shadow.intensity = far.shadow.intensity = 1 - 0.5 * st * (1 - ey);
  hemi.color.setRGB(...P.hs); hemi.groundColor.setRGB(...P.hg); hemi.intensity = P.hi + fl * 1.1; SSM.scene.environmentIntensity = P.ei * (1 + fl * 0.45);
  SSM.renderer.toneMappingExposure = P.exp * n.exposure;
  /* fog and haze */
  const fogK = Math.max(0.05, n.fog), rainK = smooth(n.rain); const f = SSM.scene.fog; f.near = P.fn / fogK * (1 - 0.7 * rainK * (1 - st)); f.far = Math.max(f.near + 50, P.ff / fogK * (1 - 0.35 * rainK * (1 - st)) * (1 - 0.35 * smooth(n.wall)));
  FOG[0] = realSun.x; FOG[1] = realSun.y; FOG[2] = realSun.z; FOG[3] = 1;
  const wd = 0.75 * smooth(n.wall) * (1 - ey) + 0.35 * st * (1 - ey);
  for (let i = 0; i < 3; i++) { const z = fl * (0.10 + 0.03 * i); FOG[4 + i] = P.hor[i] + z; FOG[8 + i] = P.sunH[i] + z; FOG[12 + i] = (P.shade[i] * 0.55 + P.hor[i] * 0.18) + z; }
  FOG[7] = n.mist * 0.010; FOG[11] = lerp(2.2, 1.5, st); FOG[15] = wd; FOG[16] = -0.99; FOG[17] = 0.12; FOG[18] = 0.16;
  sky.colors.hazeSun.setRGB(...P.sunH); f.color.setRGB(...P.hor).lerp(sky.colors.hazeSun, 0.35);
  sky.colors.zenith.setRGB(...P.zen); sky.colors.horizon.setRGB(...P.hor); sky.colors.sun.setRGB(...P.sun); sky.colors.haze.copy(f.color);
  /* dome */
  for (const u of [U, Uenv]) { u.uSun.value.copy(realSun); u.uMoon.value.copy(moon); put3(u.uZen.value, P.zen); put3(u.uMid.value, P.mid); put3(u.uGlow.value, P.glow, 1.25); put3(u.uLit.value, P.lit, 1.12 + 0.2 * (1 - P.night)); put3(u.uShade.value, P.shade, 0.92); put3(u.uKey.value, P.sun, P.si * 0.30);
    put3(u.uGround.value, P.hg, 0.30 + 0.06 * P.si); put3(u.uDisc.value, P.sun, 34 * (1 - st) * smooth(inv(-0.05, 0.02, up)) * (1 - ey)); u.uW.value.set(n.storm, n.wall, n.eye, n.clouds); u.uHazeK.value = P.haze; u.uStars.value = P.star * (1 - st * 0.5) * (1 - ey); u.uBow.value = n.bow * (1 - st) * (1 - ey) * smooth(inv(0.02, 0.12, up)); }
  /* weather everyone feels */
  SSM.u.uWet.value = clamp(n.wet); SSM.u.uNight.value = clamp(P.night);
};

/* Paint the cloud panorama: all of it at once, or one upright slice. Under a full
   storm ceiling or inside the eye nobody can see it, so it is left alone. */
let cur = [0, 0, 1], stale = true; const panoFor = { c: -1, e: -1, d: new T.Vector3() };   /* cur: which of the three sheets is fading out, fading in, being painted */
const hidden = () => now.storm > 0.96 || now.eye > 0.75;
const paintPano = (rt, x0, x1) => { const u = panoMat.uniforms; u.uL.value.copy(keyDir); u.uCl.value.set(now.clouds, now.storm, 1 - smooth(now.eye), 0); u.uDrift.value.set(drift.x, drift.z, drift.y, 0);
  rt.scissorTest = true; rt.scissor.set(x0, 0, x1 - x0, rt.height); rt.viewport.set(0, 0, rt.width, rt.height); drawQuad(panoMat, rt); };
const paintAll = () => { if (hidden()) { stale = true; return; }
  if (!stale && Math.abs(panoFor.c - now.clouds) < 0.02 && Math.abs(panoFor.e - now.eye) < 0.02 && panoFor.d.angleTo(keyDir) < 0.05) return;   /* already right: do not paint it again */
  paintPano(panos[0], 0, panos[0].width); for (const u of [U, Uenv]) { u.tA.value = u.tB.value = panos[0].texture; u.uMix.value = 0; } cur = [0, 0, 1]; slice = 0; stale = false; panoFor.c = now.clouds; panoFor.e = now.eye; panoFor.d.copy(keyDir); };
const paintSome = () => { if (hidden()) return; if (!slice) { panoFor.nc = now.clouds; panoFor.ne = now.eye; panoFor.nd = keyDir.clone(); }
  const rt = panos[cur[2]], w = rt.width, a = Math.floor(slice / SLICES * w), b = Math.floor((slice + 1) / SLICES * w); paintPano(rt, a, b); slice++;
  if (slice >= SLICES) { slice = 0; stale = false; panoFor.c = panoFor.nc; panoFor.e = panoFor.ne; panoFor.d.copy(panoFor.nd); const done = cur[2]; const free = [0, 1, 2].find(i => i !== done && i !== cur[1]); cur = [cur[1], done, free]; for (const u of [U, Uenv]) { u.tA.value = panos[cur[0]].texture; u.tB.value = panos[cur[1]].texture; } }
  U.uMix.value = Uenv.uMix.value = slice / SLICES; };
/* Photograph the sky onto a small cube and blur it, for reflections and soft fill light. Reuses its targets. */
const paintEnv = () => { const r = SSM.renderer, tm = r.toneMapping, sh = r.shadowMap.enabled; r.toneMapping = T.NoToneMapping; r.shadowMap.enabled = false; cubeCam.update(r, envScene); const t = pmrem.fromCubemap(cubeRT.texture, pmTarget); r.toneMapping = tm; r.shadowMap.enabled = sh; if (!pmTarget) { pmTarget = t; SSM.scene.environment = t.texture; } };

/* That is a lot of work for one picture, so while the weather is changing it is done a little at a time: the sky first, then
   the blurriest copies, because they light everything, then the sharper ones that only shiny things show. At a cut it
   is all done at once; on a phone, only the first part, and the rest over the next few pictures. The steps are the library's own (three.js r188),
   taken one by one and with a quarter of the samples; if a later version of it works differently, we go back to asking for it all in one. */
let steps = []; const TOPS = 5, FEW = 64;
const quiet = (fn) => { const r = SSM.renderer, tm = r.toneMapping, sh = r.shadowMap.enabled, was = r.getRenderTarget(); r.toneMapping = T.NoToneMapping; r.shadowMap.enabled = false; try { fn(r); } finally { r.setRenderTarget(was); r.toneMapping = tm; r.shadowMap.enabled = sh; } };
const canStep = () => pmTarget && pmTarget.width === 256 && pmrem._cubeMapGenerator && pmrem._ggxMaterial && pmrem._integrationMaterial && pmrem._getSourceTarget && T.PMREMGenerator.lodToRoughness && pmrem._cubeMapGenerator._cubeCamera && pmrem._cubeMapGenerator._cubeCamera.children.length === 6;
const blurFace = (r, level, f0, f1) => { const g = pmrem._cubeMapGenerator, src = pmrem._getSourceTarget(), rough = T.PMREMGenerator.lodToRoughness(level, TOPS), far = level > TOPS - 3, m = far ? pmrem._integrationMaterial : pmrem._ggxMaterial, u = m.uniforms, size = pmTarget.width >> level;
  u.envMap.value = src.texture; u.roughness.value = rough; if (far) u.sourceLod.value = Math.log2(256 / u.sourceSize.value); else u.lodBias.value = rough > 0 ? 8 + 0.5 * Math.log2(6 / (FEW * rough ** 4)) + 0.5 : 0;
  g._boxMesh.material = m; pmTarget.viewport.set(0, 0, size, size); for (let f = f0; f < f1; f++) { r.setRenderTarget(pmTarget, f, level); r.render(g._boxMesh, g._cubeCamera.children[f]); } pmTarget.viewport.set(0, 0, pmTarget.width, pmTarget.height); };
const planEnv = () => [(r) => { cubeCam.update(r, envScene); pmrem._cubeMapGenerator.fromTexture(cubeRT.texture, pmrem._getSourceTarget()); }, (r) => { blurFace(r, 5, 0, 6); blurFace(r, 4, 0, 6); }, (r) => blurFace(r, 3, 0, 3), (r) => blurFace(r, 3, 3, 6), (r) => blurFace(r, 2, 0, 6), (r) => blurFace(r, 1, 0, 2), (r) => blurFace(r, 1, 2, 4), (r) => blurFace(r, 1, 4, 6), (r) => blurFace(r, 0, 0, 6)];
const startEnv = (now) => { if (!canStep()) return paintEnv(); steps = planEnv(); if (now) for (let i = SSM.quality.bloom || SSM.dev ? 99 : 4; i-- && steps.length;) stepEnv(); };
const stepEnv = () => { const s = steps.shift(); if (s) quiet(s); };
/* While loading: once in the library's way, which makes all its parts, and once in ours. */
const firstEnv = () => { paintEnv(); const m = pmrem._ggxMaterial, a = '#define GGX_SAMPLES 256u'; if (!canStep() || !m.fragmentShader.includes(a)) { pmrem._ggxMaterial = null; return; } m.fragmentShader = m.fragmentShader.replace(a, `#define GGX_SAMPLES ${FEW}u`); m.needsUpdate = true; startEnv(); while (steps.length) stepEnv(); };

/* ---------- the final picture ---------- */
let composer = null, bloom, grade, overlay = null, rt2;
const FRAG_GRADE = `varying vec2 vUv; uniform sampler2D tDiffuse,tBright,tN; uniform vec4 uA,uB,uShaft; uniform vec3 uTint,uLow,uHigh,uShaftC; uniform float uT,uDrops,uAspect;
#include <tonemapping_pars_fragment>
/* from the light in the scene to the light on the screen */
vec3 show(vec3 c){ return sRGBTransferOETF(vec4(ACESFilmicToneMapping(c),1.0)).rgb; }
/* water on the lens: a few fat drops that sit, and some that run */
vec3 drop(vec2 uv, float n, float sp, float seed){ vec2 g=vec2(uv.x*uAspect,uv.y)*n; float cx=floor(g.x); g.y+=uT*sp*(0.6+0.8*fract(sin(cx*12.7+seed)*437.5)); vec2 id=vec2(cx,floor(g.y)); vec3 r=fract(sin(vec3(dot(id,vec2(127.1,311.7)),dot(id,vec2(269.5,183.3)),dot(id,vec2(419.2,371.9)))+seed)*43758.5453); vec2 p=fract(g)-0.5-(r.xy-0.5)*0.55; p.y*=sp>0.0?0.62:0.9; float R=0.07+0.13*r.z*r.z, l=length(p); float life=sp>0.0?1.0:smoothstep(0.0,0.1,fract(uT*0.13+r.x))*(1.0-smoothstep(0.5,1.0,fract(uT*0.13+r.x))); float m=smoothstep(R,R*0.55,l)*step(r.y,uDrops*0.11)*life; return vec3(p/R*m, m); }
void main(){ vec2 uv=vUv, c=uv-0.5; float lens=0.0;
  if(uDrops>0.01){ vec3 a=drop(uv,5.0,0.0,1.0), b=drop(uv,9.0,0.5,5.0); vec3 k=a+b; lens=clamp(k.y,-0.8,1.0); uv-=k.xy*vec2(0.030/uAspect,0.030); uv=clamp(uv,0.001,0.999); }
  vec3 col; vec2 bl=uB.xy+c*uB.z; float cd=dot(c,c);
  if(abs(bl.x)+abs(bl.y)>0.0006){ float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))); col=vec3(0.0); for(int i=0;i<8;i++){ col+=show(texture2D(tDiffuse,uv-bl*((float(i)+j)/8.0-0.35)).rgb); } col/=8.0; }
  else { vec2 o=c*cd*uB.w; col=show(vec3(texture2D(tDiffuse,uv+o).r,texture2D(tDiffuse,uv).g,texture2D(tDiffuse,uv-o).b)); }
  col*=1.0-lens*0.30;
  if(uShaft.z>0.003){ float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.00583715,0.06711056)))); vec2 st=(uShaft.xy-uv)*0.075; vec3 a=vec3(0.0); vec2 q=uv+st*j; float w=1.0; for(int i=0;i<11;i++){ vec2 z=(q-uShaft.xy)*vec2(uAspect,1.0); a+=min(texture2D(tBright,q).rgb,vec3(3.0))*w*smoothstep(0.20,0.02,dot(z,z)); q+=st; w*=0.90; } a=1.0-exp(-a*uShaft.z*uShaftC); col=1.0-(1.0-col)*(1.0-a); }
  float l=dot(col,vec3(0.2126,0.7152,0.0722));
  col=mix(vec3(l),col,uA.y); col=clamp(col,0.0,1.0);
  col=mix(col,col*col*(3.0-2.0*col),uA.z);                       /* contrast: a gentle S curve */
  col+=uLow*(1.0-l)*(1.0-l)*(1.0-l)*0.32; col*=mix(vec3(1.0),uHigh,smoothstep(0.25,1.0,l)*0.85); col*=uTint;
  float v=smoothstep(0.18,0.95,cd*2.0*(1.0+0.25*(uAspect-1.7))); col*=1.0-uA.x*v*vec3(1.0,0.95,0.90);
  col=mix(col,vec3(0.97,0.99,1.0),uA.w);
  col+=(fract(52.9829189*fract(dot(gl_FragCoord.xy+fract(uT)*61.0,vec2(0.06711056,0.00583715))))-0.5)/255.0;   /* a grain too fine to see, so skies do not band */
  gl_FragColor=vec4(col,1.0); }`;
const FRAG_OVER = 'varying vec2 vUv; uniform vec4 uA; uniform vec3 uTint; void main(){ vec2 c=vUv-0.5; float v=smoothstep(0.18,0.95,dot(c,c)*2.0)*uA.x; float a=1.0-(1.0-v*0.9)*(1.0-uA.w); gl_FragColor=vec4(mix(vec3(0.02,0.05,0.06),vec3(0.97,0.99,1.0),uA.w/max(a,0.001)),a); }';
const makePost = () => {
  const r = SSM.renderer, s = r.getDrawingBufferSize(new T.Vector2());
  if (composer) { composer.dispose(); bloom.dispose(); composer = null; }
  if (!SSM.quality.bloom) { if (!overlay) overlay = shader(FRAG_OVER, { uA: { value: new T.Vector4() }, uTint: { value: new T.Vector3(1, 1, 1) } }, { transparent: true, toneMapped: false }); return; }
  /* The scene is drawn into a smooth-edged, high-range target; only that one needs the extra samples. */
  rt2 = new T.WebGLRenderTarget(s.x, s.y, { type: T.HalfFloatType, samples: SSM.quality.msaa }); composer = new T.EffectComposer(r, rt2); composer.renderTarget1.samples = 0; rt2 = composer.renderTarget2;   /* the scene goes into the second of the two, so that is the one whose smoothing counts */
  composer.setPixelRatio(r.getPixelRatio()); composer.setSize(innerWidth, innerHeight);
  composer.addPass(new T.RenderPass(SSM.scene, SSM.camera));
  bloom = new T.UnrealBloomPass(new T.Vector2(s.x / 2, s.y / 2), 0.3, 0.55, 1.6); const base = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => base(w * 0.5, h * 0.5); bloom.highPassUniforms.smoothWidth.value = 0.8; bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader.replace('65504.0', '5.0');   /* a wet road under a low sun must not swallow the picture */ composer.addPass(bloom);
  grade = new T.ShaderPass(shader(FRAG_GRADE, { toneMappingExposure: { value: 1 }, tDiffuse: { value: null }, tBright: { value: bloom.renderTargetBright.texture }, tN: { value: null }, uA: { value: new T.Vector4() }, uB: { value: new T.Vector4() }, uShaft: { value: new T.Vector4() }, uShaftC: { value: new T.Vector3() }, uTint: { value: new T.Vector3(1, 1, 1) }, uLow: { value: new T.Vector3() }, uHigh: { value: new T.Vector3(1, 1, 1) }, uT: { value: 0 }, uDrops: { value: 0 }, uAspect: { value: 1.78 } }, { toneMapped: false })); composer.addPass(grade);
};
SSM.on('pixels', (k) => { if (composer) { composer._pixelRatio = k; composer.setSize(innerWidth, innerHeight); } });
/* Take up a cheaper setting in the middle of the talk without repainting the sky: no blink, no pause. */
sky.ease = () => { if (!sky.ready) return; sizeShadows(); if (rt2 && rt2.samples !== SSM.quality.msaa) { rt2.samples = SSM.quality.msaa; rt2.dispose(); } };
/* The graphics card needs a moment to learn each kind of surface the first time it meets one. Teach it all of them
   while the loading bar is still up, so that nothing stops for breath in the middle of a sentence. It learns by itself, so
   meanwhile we model the rest of the cast. Give up waiting for it after six seconds. Then comes the dress rehearsal.
   say(k) moves the loading bar, k from 0 to 1. */
const pause = () => new Promise(ok => setTimeout(ok, 0)), SLOW = 9000;   /* on a very slow machine, neither the modelling nor the rehearsal may keep anybody waiting for longer than this */
sky.warm = async (say = () => {}) => { paintAll(); firstEnv();   /* the sky has to be painted first: every surface reflects it */
  const r = SSM.renderer, was = r.getRenderTarget(); r.setRenderTarget(composer ? rt2 : null); let done; try { done = r.compileAsync(SSM.scene, SSM.camera); } finally { r.setRenderTarget(was); }
  const patience = Promise.race([done, new Promise(ok => setTimeout(ok, 6000))]).catch(() => {}); await pause();
  const seen = new Set(), send = (v) => { if (v && v.isTexture && !v.isRenderTargetTexture && v.image) seen.add(v); };
  SSM.scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) { for (const k in m) send(m[k]); if (m.uniforms) for (const k in m.uniforms) send(m.uniforms[k].value); } });
  { let n = 0, t = performance.now(); for (const v of seen) { r.initTexture(v); n++; if (performance.now() - t > 80) { say(0.3 * n / seen.size); await pause(); t = performance.now(); } } }
  const next = SSM.people && SSM.people.modelNext; if (next) { const by = performance.now() + SLOW; let left = 0, all = 0; do { await pause(); left = SSM.safe('model', next) || 0; all = Math.max(all, left); say(0.3 + 0.35 * (1 - left / (all || 1))); } while (left && performance.now() < by); if (!left) SSM.safe('model', next); }
  SSM.safe('paint', SSM.sortPaint); /* the people have only just arrived */ await patience; say(0.65); try { await rehearse(k => say(0.65 + 0.35 * k)); } catch (e) { SSM.safe('rehearse', () => { throw e; }); } say(1); };
/* The dress rehearsal. A shape goes over to the graphics card the first time it is drawn, and so does everything the card still
   has to learn about it. So draw every single thing once, where nobody can see it: a few at a time, into a picture eight dots wide,
   with shadows, and including whatever is still hidden, waiting for its scene. Each small picture puts everything back exactly as
   it was before the next one starts. */
const rehearse = async (say) => {
  const r = SSM.renderer, S = SSM.scene, HERE = 5, cam = SSM.camera.clone(), sh = sun.shadow, all = [], sized = r.getViewport(new T.Vector4());
  cam.layers.set(HERE); if (SSM.flora && SSM.flora.prepare) SSM.safe('flora.prepare', SSM.flora.prepare);
  const tiny = composer ? new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType, samples: rt2.samples }) : null;   /* the same kind of picture as the real one, or the lesson does not count */
  const act = (some) => { const hid = [], dark = [], put = [], before = S.onBeforeRender, maps = SSM.mapShadows, few = new Set(some);
    /* a lamp that is off stays off: one lamp more would be a different lesson for every surface */
    const look = (o, off) => { off = off || !o.visible; if (o.isLight) { if (off && o.visible) dark.push(o); else if (!off) { put.push([o.layers, 'mask', o.layers.mask]); o.layers.enable(HERE); } } else if (!o.visible) { hid.push(o); o.visible = true; }
      if (!o.isLight) { put.push([o.layers, 'mask', o.layers.mask]); o.layers.mask = few.has(o) ? 1 << HERE : 0; if (few.has(o)) { put.push([o, 'frustumCulled', o.frustumCulled]); o.frustumCulled = false; for (const k of ['onBeforeRender', 'onAfterRender', 'onBeforeShadow', 'onAfterShadow']) if (Object.hasOwn(o, k)) { put.push([o, k, o[k]]); o[k] = () => {}; } if (o.isInstancedMesh && !o.count) { put.push([o, 'count', 0]); o.count = 1; } const g = o.geometry; if (g && g.isInstancedBufferGeometry && !g.instanceCount) { put.push([g, 'instanceCount', 0]); g.instanceCount = 1; } } }
      for (const c of o.children) look(c, off); };
    try { look(S, false); dark.forEach(l => { l.visible = false; }); S.onBeforeRender = () => {}; SSM.mapShadows = () => {}; sh.needsUpdate = true; r.setRenderTarget(tiny); if (!tiny) r.setViewport(0, 0, 8, 8); r.render(S, cam); }
    finally { S.onBeforeRender = before; SSM.mapShadows = maps; hid.forEach(o => { o.visible = false; }); dark.forEach(l => { l.visible = true; }); for (let i = put.length; i--;) put[i][0][put[i][1]] = put[i][2]; r.setRenderTarget(null); if (!tiny) r.setViewport(sized); } };
  const weigh = (o) => { const g = o.geometry; let n = o.instanceMatrix ? o.count * 64 : 0; for (const k in g.attributes) { const a = g.attributes[k]; n += ((a.array || a.data && a.data.array) || 0).byteLength || 0; } for (const k in g.morphAttributes) for (const a of g.morphAttributes[k]) n += (a.array || 0).byteLength || 0; return n; };
  /* A phone has no memory to spare for things it may never show: of what is hidden, it only rehearses one of each kind of surface. */
  const lean = SSM.fine < 1, known = new Set(), behind = [], cast = (o, off) => { off = off || !o.visible; if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material) (off ? behind : all).push(o); for (const c of o.children) cast(c, off); }, kind = (o) => [].concat(o.material).map(m => m.id) + (o.isInstancedMesh ? 'many' : '') + (o.instanceColor ? 'dyed' : '') + (o.isSkinnedMesh ? 'body' : '') + (o.castShadow ? 'dark' : '');
  cast(S, false); if (lean) all.forEach(o => known.add(kind(o))); for (const o of behind) { const k = kind(o); if (lean && known.has(k)) continue; known.add(k); all.push(o); }
  r.initRenderTarget(far.shadow.map);   /* the city's shadow map has not been drawn yet, but every surface asks for one: without it the graphics card refuses to draw any of them */
  const far0 = far.shadow.needsUpdate, by = performance.now() + SLOW; sky.hurried = false; far.shadow.needsUpdate = false; let group = [], mb = 0;
  try { for (let i = 0; i < all.length; i++) { group.push(all[i]); mb += weigh(all[i]) / 1e6; if (group.length < 40 && mb < 6 && i < all.length - 1) continue; SSM.safe('rehearse', () => act(group)); group = []; mb = 0; say((i + 1) / all.length); await pause(); if (performance.now() > by) { sky.hurried = i < all.length - 1; break; } }
    /* For shadows, three.js keeps one recipe for each sort of thing and side, and it only looks for one when a thing of another sort comes next. So show it every sort after a different one: the same two things, twice over. */
    const sorts = new Map(), sort = (o) => [!!o.isInstancedMesh, !!o.instanceColor, !!o.isSkinnedMesh, (o.geometry.morphAttributes.position || 0).length].join(); for (const o of all) if (o.castShadow && o.isMesh && !o.customDepthMaterial && !Array.isArray(o.material)) { const k = sort(o) + '/' + (o.material.shadowSide == null ? o.material.side : 'own' + o.material.shadowSide); if (!sorts.has(k)) sorts.set(k, o); }
    for (const a of sorts.values()) { const b = [...sorts.values()].find(o => sort(o) !== sort(a)); if (b) for (let i = 0; i < 2; i++) SSM.safe('rehearse', () => act([a, b])); }
    /* the car has a different body for each era, and only one of them was on */
    const H = SSM.vehicles && SSM.vehicles.hero; if (H && H.stage) SSM.safe('rehearse car', () => { const n = H.stageN; for (let i = 0; i < 7; i++) if (i !== n) { H.stage(i, true); act([H.shell, H.helm]); } H.stage(n, true); });
    for (const g of bolts) { const was = bolt.geometry; bolt.geometry = g; SSM.safe('rehearse', () => act([bolt])); bolt.geometry = was; }
  } finally { if (tiny) tiny.dispose(); far.shadow.needsUpdate = far0; }
  if (!composer) drawQuad(overlay, null); };   /* the glow, the lens and the shadows of the city get their turn when core.js times a few whole pictures, just after this */
sky.applyQuality = () => { if (sky.ready) { makePost(); sizeShadows(); wantSnap = true; } };
const tintC = new T.Color(), feed = () => { /* hand SSM.post to the last pass */
  const p = SSM.post, u = composer ? grade.material.uniforms : overlay.uniforms, t = u.uTint.value; if (typeof p.tint === 'number') { const k = clamp(p.tint, -1, 1); t.set(1 + 0.16 * k, 1 + 0.03 * Math.abs(k) * (k < 0 ? 1 : 0), 1 - 0.2 * k); } else { tintC.set(p.tint || '#ffffff'); t.set(0.4 + 0.6 * tintC.r, 0.4 + 0.6 * tintC.g, 0.4 + 0.6 * tintC.b); }
  const wash = clamp((p.flash || 0) + sky.flash * sky.flashScale * 0.05); u.uA.value.set(clamp(p.vignette) * (1 + 0.5 * now.storm), P.sat * p.saturation, clamp(0.16 * p.contrast + (p.contrast - 1), -0.6, 1), wash); if (!composer) return;
  bloom.strength = 0.26 * p.bloom * (1 + 0.5 * P.night); bloom.threshold = P.thr; const b = clamp(p.blur), a = p.blurAngle; u.uB.value.set(typeof a === 'number' ? Math.cos(a) * b * 0.05 : 0, typeof a === 'number' ? Math.sin(a) * b * 0.05 : 0, typeof a === 'number' ? 0 : b * 0.16, 0.005);
  put3(u.uLow.value, P.low, 0.55); put3(u.uHigh.value, P.high); u.toneMappingExposure.value = SSM.renderer.toneMappingExposure; u.uT.value = SSM.wall % 1000; u.uAspect.value = SSM.camera.aspect; u.uDrops.value = smooth(now.rain) * (1 - smooth(now.eye)) * (sky.lens == null ? 1 : sky.lens);
  /* sunbeams, when the sun is in or near the frame */
  v1.copy(realSun).multiplyScalar(1000).add(SSM.camera.position).project(SSM.camera); SSM.camera.getWorldDirection(v2); const facing = v2.dot(realSun), edge = 1 - smooth(inv(0.9, 1.7, Math.max(Math.abs(v1.x), Math.abs(v1.y)))); u.uShaft.value.set(v1.x * 0.5 + 0.5, v1.y * 0.5 + 0.5, facing > 0.1 ? 0.06 * edge * (1 - smooth(now.storm)) * (1 - smooth(now.eye)) * smooth(inv(-0.03, 0.04, realSun.y)) : 0, 0); put3(u.uShaftC.value, P.glow);
};

/* The library gives each shadow map a full-colour picture that nothing ever looks at, and finer depth than we need: eight bytes
   a dot. These use three. */
const slimMap = (s) => { const n = s.mapSize.x; if (s.map && s.map.width === n) return; if (s.map) { if (s.map.depthTexture) s.map.depthTexture.dispose(); s.map.dispose(); }
  const m = s.map = new T.WebGLRenderTarget(n, n, { format: T.RedFormat, type: T.UnsignedByteType, minFilter: T.NearestFilter, magFilter: T.NearestFilter }), d = m.depthTexture = new T.DepthTexture(n, n, T.UnsignedShortType); d.format = T.DepthFormat; d.compareFunction = T.LessEqualCompare; d.minFilter = d.magFilter = T.LinearFilter; };
/* ---------- shadows that follow the player without shimmering ---------- */
const sizeShadows = () => { const q = SSM.quality, s = sun.shadow, R = q.shadowRange; s.mapSize.set(q.shadow, q.shadow); slimMap(s); Object.assign(s.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 620 }); s.camera.updateProjectionMatrix(); s.bias = -0.00022; s.normalBias = R * 2 / q.shadow * 1.35; s.radius = 1.15;
  const f = far.shadow, FR = 700; f.mapSize.set(2048, 2048); slimMap(f); Object.assign(f.camera, { left: -FR, right: FR, top: FR * 0.9, bottom: -FR * 0.9, near: 1, far: 2200 }); f.camera.updateProjectionMatrix(); f.bias = -0.0006; f.normalBias = 0.9; f.radius = 1.2; f.autoUpdate = false; f.needsUpdate = true; };
const lastFar = new T.Vector3(0, 1, 0); let busy = false;   /* busy: this picture has reflections to do */
const aimShadows = () => { const R = SSM.quality.shadowRange, texel = 2 * R / sun.shadow.mapSize.x; SSM.camera.getWorldDirection(v1); v1.y = 0;
  /* Look a little ahead of the player, because behind the camera nobody sees the shadows. */
  v2.copy(SSM.focus); if (v2.distanceToSquared(SSM.camera.position) > 360000) v2.copy(SSM.camera.position); v2.addScaledVector(v1, R * 0.55); v2.y = clamp(v2.y, -5, 40);
  m1.lookAt(keyDir, v3.set(0, 0, 0), T.Object3D.DEFAULT_UP); q1.setFromRotationMatrix(m1); v2.applyQuaternion(qInv.copy(q1).invert()); v2.x = Math.round(v2.x / texel) * texel; v2.y = Math.round(v2.y / texel) * texel; v2.applyQuaternion(q1);
  sun.target.position.copy(v2); sun.position.copy(v2).addScaledVector(keyDir, 320); sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
  /* The shadow map of the whole city is the heaviest drawing there is, so it is redrawn as seldom as possible. At a cut, straight for where the light
     is going to be, so that a sunset need not be redrawn on its way. Without a cut, only when the light has turned four degrees, which is about when a
     distant shadow can be seen to move, and once more when it has come to rest; and not in a picture that also has reflections to do. */
  lightAt(later('hour'), later('storm'), later('eye'), goal); const age = SSM.wall - farAt, off = lastFar.angleTo(goal) > 0.012, turned = off ? lastFar.angleTo(keyDir) : 0;
  if (farDue || (SSM.isCut ? off || age > 9 : (!busy || turned > 0.14) && (turned > 0.07 && age > 0.4 || off && keyDir.angleTo(goal) < 0.002 || age > 60))) { v2.copy(farDue || SSM.isCut ? goal : keyDir);
    far.target.position.set(25, 0, 20); far.position.set(25, 0, 20).addScaledVector(v2, 1000); far.updateMatrixWorld(); far.target.updateMatrixWorld(); far.shadow.needsUpdate = true; farDue = false; farAt = SSM.wall; lastFar.copy(v2); } };

/* ---------- drawing one frame ---------- */
const shadeAt = new T.Vector3(), slid = (note) => { for (const V of SSM.vehicles.all) { if (note) { V.shadeX = V.x; V.shadeZ = V.z; } else if (V.group.visible && Math.abs(V.x - SSM.focus.x) < 45 && Math.abs(V.z - SSM.focus.z) < 45 && Math.hypot(V.x - V.shadeX, V.z - V.shadeZ) > 0.12) return true; } return false; };
const render = SSM.render = () => {
  const r = SSM.renderer; r.info.autoReset = false; r.info.reset(); if (!sky.ready) { r.render(SSM.scene, SSM.camera); return; }
  busy = steps.length > 0; if (wantSnap) { paintAll(); startEnv(true); envAt = SSM.wall; envDue = false; farDue = true; wantSnap = false; frames = 0; }
  else { paintSome(); if (steps.length) stepEnv(); else if (envDue && SSM.wall - envAt > (SSM.quality.bloom ? 0.45 : 1.2)) { startEnv(); envAt = SSM.wall; envDue = false; } }
  aimShadows(); /* a slower machine draws the sharp shadows less often, but not while the thing in view, or a car close to it, is moving away from its own shadow */
  const due = SSM.isCut || frames % (SSM.quality.shade || 1) === 0 || Math.hypot(SSM.focus.x - shadeAt.x, SSM.focus.z - shadeAt.z) > 0.06 || slid(false); sun.shadow.needsUpdate = due; if (due) { shadeAt.copy(SSM.focus); slid(true); } feed();
  if (composer) { composer.writeBuffer = composer.renderTarget1; composer.readBuffer = composer.renderTarget2; composer.render(0.016); }
  else { r.setRenderTarget(null); r.render(SSM.scene, SSM.camera); if (SSM.post.flash > 0.002 || SSM.post.vignette > 0.01 || sky.flash > 0.01) drawQuad(overlay, null); }
  frames++;
};

/* ---------- rain ----------
   A box of falling streaks that travels with the camera but stays still in the
   world, and little crowns of water where drops land. */
const RBOX = [34, 20, 34], fall = [new T.Vector3(), new T.Vector3()], rainV = new T.Vector3(), camV = new T.Vector3(), camWas = new T.Vector3(); let rain, splash, splashData;
const FALLS = `uniform vec3 uOff0,uOff1,uVel,uCamV; uniform float uPix; attribute vec4 iOff; varying vec2 vQ; varying float vA;
void main(){ vec3 box=vec3(${RBOX.map(v => v.toFixed(1)).join(',')}); vec3 vel=uVel*(iOff.w>0.5?1.0:0.82); vec3 p=iOff.xyz*box+(iOff.w>0.5?uOff0:uOff1); vec3 rel=mod(p-cameraPosition+box*0.5,box)-box*0.5; vec3 vr=vel-uCamV; float sp=length(vr); vec3 dir=vr/max(sp,0.01);
  float D=length(rel); vec3 side=normalize(cross(dir,-rel/max(D,0.01))+1e-4); float len=clamp(sp*0.026,0.25,1.5)*(0.7+0.6*fract(iOff.w*7.0)), w0=0.0042+D*0.0010, wid=max(w0,D*uPix*0.62); vec3 q=rel+cameraPosition+dir*position.y*len+side*position.x*wid;
  vQ=position.xy; vA=(w0/wid)*smoothstep(0.7,2.6,D)*(1.0-smoothstep(9.0,17.0,D))*(0.35+0.65*fract(iOff.w*13.0)); gl_Position=projectionMatrix*viewMatrix*vec4(q,1.0); }`;
const makeRain = () => {
  const N = SSM.quality.rain, R = SSM.rng(77), g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, -1, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new Float32Array(N * 4); for (let i = 0; i < a.length; i++) a[i] = R(); g.setAttribute('iOff', new T.InstancedBufferAttribute(a, 4)); g.instanceCount = 0;
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uOff0: { value: fall[0] }, uOff1: { value: fall[1] }, uVel: { value: rainV }, uCamV: { value: camV }, uPix: { value: 0.002 }, uCol: { value: new T.Vector3() } }, vertexShader: FALLS,
    fragmentShader: 'uniform vec3 uCol; varying vec2 vQ; varying float vA; void main(){ float a=clamp(vA*(1.0-vQ.x*vQ.x)*smoothstep(-0.5,0.25,vQ.y)*0.46,0.0,1.0); gl_FragColor=vec4(uCol,a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  rain = new T.Mesh(g, m); rain.frustumCulled = false; rain.renderOrder = 60; rain.visible = false; rain.name = 'rain'; SSM.scene.add(rain);
  /* splashes: a flat ring and an upright crown per drop */
  const M = SSM.qualityName === 'low' ? 90 : SSM.qualityName === 'high' ? 340 : 220, h = new T.InstancedBufferGeometry(); h.setAttribute('position', new T.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1, -1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); h.setAttribute('kind', new T.Float32BufferAttribute([0, 0, 0, 0, 1, 1, 1, 1], 1)); h.setIndex([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7]);
  splashData = { n: M, a: new T.InstancedBufferAttribute(new Float32Array(M * 4), 4), born: new Float32Array(M), rng: SSM.rng(5) }; splashData.a.setUsage(T.DynamicDrawUsage); for (let i = 0; i < M; i++) splashData.born[i] = -R() * 0.45; h.setAttribute('iPos', splashData.a); h.instanceCount = 0;
  const sm = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uCol: m.uniforms.uCol }, vertexShader: `attribute float kind; attribute vec4 iPos; varying vec2 vQ; varying float vK,vL;
    void main(){ float l=iPos.w; vK=kind; vL=l; vQ=kind<0.5?position.xz:position.xy; vec3 p=iPos.xyz; vec2 f=normalize(cameraPosition.xz-p.xz+1e-4); if(kind<0.5) p+=vec3(position.x,0.02,position.z)*(0.03+0.17*l); else p+=vec3(-f.y,0.0,f.x)*position.x*(0.025+0.045*l)+vec3(0.0,position.y*(0.025+0.085*sin(min(l*1.5,1.0)*3.14)),0.0); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0); }`,
    fragmentShader: 'uniform vec3 uCol; varying vec2 vQ; varying float vK,vL; void main(){ float a; if(vK<0.5){ float r=length(vQ); a=smoothstep(0.62,0.86,r)*smoothstep(1.0,0.90,r)*(1.0-vL)*0.55; } else { float x=abs(vQ.x), y=vQ.y; float c=exp(-pow((x-0.25-0.55*y)*7.0,2.0))+exp(-pow(x*6.0,2.0))*0.6; a=c*(1.0-y)*(1.0-vL)*0.55*step(vL,0.7); } if(a<0.01) discard; gl_FragColor=vec4(uCol*1.15,min(a,1.0));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  splash = new T.Mesh(h, sm); splash.frustumCulled = false; splash.renderOrder = 59; splash.visible = false; splash.name = 'splashes'; SSM.scene.add(splash);
};
const moveRain = (dt, wdt) => {
  const k = clamp(now.rain) * (1 - smooth(now.eye)), W = SSM.u.uWindDir.value, w = SSM.u.uWind.value; rainV.set(W.x * w * 5.2, -17, W.y * w * 5.2);
  fall[0].addScaledVector(rainV, dt); fall[1].addScaledVector(rainV, dt * 0.82); for (const f of fall) { f.x %= RBOX[0]; f.y %= RBOX[1]; f.z %= RBOX[2]; }
  if (wdt > 0) { v1.copy(SSM.camera.position).sub(camWas).multiplyScalar(1 / wdt); if (v1.length() > 70) v1.set(0, 0, 0); camV.lerp(v1, 1 - Math.exp(-8 * wdt)); camWas.copy(SSM.camera.position); }
  rain.material.uniforms.uPix.value = 2 * Math.tan(SSM.camera.fov * Math.PI / 360) / Math.max(200, SSM.renderer.domElement.height); rain.visible = k > 0.01; rain.geometry.instanceCount = Math.floor(SSM.quality.rain * k);
  const c = rain.material.uniforms.uCol.value, fl = sky.flash * sky.flashScale; for (let i = 0; i < 3; i++) c.setComponent(i, P.hor[i] * 0.55 + P.lit[i] * 0.75 + 0.05 + fl * 1.2);
  const S = splashData; splash.visible = k > 0.05; if (!splash.visible) return; splash.geometry.instanceCount = Math.floor(S.n * k); const A = S.a.array, cam = SSM.camera; cam.getWorldDirection(v1); const fx = Math.atan2(v1.x, v1.z);
  for (let i = 0, n = splash.geometry.instanceCount; i < n; i++) { let l = (SSM.time - S.born[i]) / 0.42; if (l >= 1 || l < 0 || S.born[i] < 0) { S.born[i] = SSM.time - (l > 3 || S.born[i] < 0 ? S.rng() * 0.42 : 0) + 1e-4; const a = fx + (S.rng() - 0.5) * 2, d = 1.5 + 24 * Math.pow(S.rng(), 0.8), x = cam.position.x + Math.sin(a) * d, z = cam.position.z + Math.cos(a) * d; A[i * 4] = x; A[i * 4 + 1] = Math.max(SSM.groundY(x, z, cam.position.y), SSM.layout.waterY); A[i * 4 + 2] = z; l = clamp((SSM.time - S.born[i]) / 0.42); } A[i * 4 + 3] = l; }
  S.a.needsUpdate = true;
};

/* ---------- lightning ---------- */
const bolts = []; let bolt, boltAge = 9, boltLen = 0.75, nextBolt = 4, boltDir = new T.Vector3(-1, 0.2, 0), boltPow = 1; const boltRng = SSM.rng(911);
const makeBolts = () => {
  for (let b = 0; b < 4; b++) { const R = SSM.rng(40 + b * 7), pos = [], idx = [], lum = [];
    const limb = (x, y, dx, dy, w, depth, l) => { const seg = depth ? 7 : 26; let px = x, py = y, nx = 0, prev = -1; for (let i = 0; i <= seg; i++) { const k = i / seg, ww = w * (1 - k * (depth ? 0.85 : 0.35)); const base = pos.length / 3; pos.push(px - ww, py, 0, px + ww, py, 0); lum.push(l * (1 - k * 0.5 * depth), l * (1 - k * 0.5 * depth)); if (prev >= 0) idx.push(prev, prev + 1, base, prev + 1, base + 1, base); prev = base;
        if (depth < 3 && i > 2 && i < seg - 1 && R() < (depth ? 0.22 : 0.42)) { const s = R() < 0.5 ? -1 : 1; limb(px, py, dx * 0.4 + s * (0.012 + 0.03 * R()), dy * (0.45 + 0.4 * R()), ww * 0.5, depth + 1, l * 0.55); }
        nx = nx * 0.35 + (R() - 0.5) * 0.075; px += (dx + nx) * (depth ? 0.55 : 1); py += dy * (0.6 + 0.8 * R()) * (depth ? 0.55 : 1); } };
    limb(0, 1, 0, -1 / 26, 0.0055, 0, 1); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('lum', new T.Float32BufferAttribute(lum, 1)); g.setIndex(idx); g.computeBoundingSphere(); bolts.push(g); }
  bolt = new T.Mesh(bolts[0], new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uI: { value: 0 } }, vertexShader: 'attribute float lum; varying float vL,vY; void main(){ vL=lum; vY=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform float uI; varying float vL,vY; void main(){ float a=uI*vL*smoothstep(1.0,0.72,vY); gl_FragColor=vec4(vec3(0.78,0.92,1.0)*9.0*a,a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); bolt.visible = false; bolt.renderOrder = 40; bolt.name = 'lightning'; bolt.frustumCulled = false; SSM.scene.add(bolt);
};
/* strike({x, z, power}) or anywhere in front of the camera. One bolt flickers twice at most: calm enough for a full room. */
const strike = (o) => { const cam = SSM.camera; cam.getWorldDirection(v1); const a = Math.atan2(v1.x, v1.z) + (boltRng() - 0.5) * 1.1, d = 420 + boltRng() * 620, x = o.x == null ? cam.position.x + Math.sin(a) * d : o.x, z = o.z == null ? cam.position.z + Math.cos(a) * d : o.z, dist = Math.hypot(x - cam.position.x, z - cam.position.z);
  bolt.geometry = bolts[boltRng.int(0, 3)]; const H = 200 + dist * 0.85; bolt.position.set(x, -4, z); bolt.scale.set(H * (boltRng() < 0.5 ? -1 : 1), H, H); bolt.rotation.set(0, Math.atan2(cam.position.x - x, cam.position.z - z), 0); boltAge = 0; boltPow = o.power == null ? 1 : o.power; 
  glint(0); SSM.emit('lightning', { x, z, dist, delay: Math.min(4, dist / 340) }); };
const glint = (dt) => { boltAge += dt; const t = boltAge / boltLen; if (t < 1) boltDir.set(bolt.position.x - SSM.camera.position.x, bolt.scale.y * 0.55, bolt.position.z - SSM.camera.position.z).normalize(); let f = 0; if (t < 1) f = (t < 0.08 ? 1 : t < 0.3 ? 1 - (t - 0.08) / 0.22 * 0.85 : t < 0.36 ? 0.75 : (1 - (t - 0.36) / 0.64) * 0.6) * boltPow; sky.flash = clamp(f, 0, 1.5); bolt.visible = f > 0.02 && t < 0.62; bolt.material.uniforms.uI.value = f; };

/* ---------- things that fly ----------
   One small shared pool per kind. Above wind 0.6 they come past in the gale;
   in the eye only the paper is left, sinking slowly. */
const junk = []; let gale = 0, paper;
const makeJunk = () => {
  const kind = (name, n, o, make) => { const b = SSM.build('sky-' + name); make(b); const gs = b.geometries(), mat = Object.keys(gs)[0], me = new T.InstancedMesh(gs[mat], o.mat || SSM.mats[mat], n); me.name = 'debris:' + name; me.frustumCulled = false; me.castShadow = false; me.receiveShadow = true; me.visible = false; me.instanceMatrix.setUsage(T.DynamicDrawUsage); SSM.scene.add(me); const R = SSM.rng(300 + junk.length * 17), L = []; for (let i = 0; i < n; i++) L.push({ a: R(), lat: R.range(-1, 1), y: R(), p: R() * TAU, s: R.range(0.8, 1.25), k: (i + 0.5) / n, rx: R.range(-1, 1), ry: R.range(-1, 1), rz: R.range(-1, 1) }); junk.push(Object.assign({ me, L, name }, o)); };
  paper = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, emissive: 0xffffff }); paper.name = 'paper'; SSM.patchMaterial(paper, { key: 'paper', wet: false, emit: 'totalEmissiveRadiance *= diffuseColor.rgb;' });   /* thin enough for the sky to shine through */
  const C = SSM.C, q = SSM.qualityName === 'low' ? 0.6 : 1, N = (n) => Math.max(2, Math.round(n * q));
  kind('page', N(46), { hi: [0.4, 9], hop: 0, speed: 1.15, tumble: 1.5, lat: 26, calm: true, mat: paper }, b => { const R = 0.5, at = (z) => [R * Math.sin(z / R), R - R * Math.cos(z / R), -z / R]; for (let i = 0; i < 6; i++) { const [z, y, rx] = at(-0.233 + i * 0.0933); b.box(0, y - 0.002, z, 0.42, 0.003, 0.096, '#fffdf4', { rx, ao: 1 }); } for (let i = 0; i < 7; i++) { const [z, y, rx] = at(-0.21 + i * 0.062); b.box(i ? -0.02 + (i % 3) * 0.01 : -0.05, y + 0.0012, z, i ? 0.32 - (i % 3) * 0.05 : 0.24, 0.002, i ? 0.013 : 0.034, i ? '#6d7480' : '#c8452e', { rx, ao: 1 }); } });
  kind('frond', N(16), { hi: [0.4, 6], hop: 0.6, speed: 1, tumble: 0.8, lat: 24 }, b => { const S = 15; for (let i = 0; i < S; i++) { const k = i / (S - 1), z = -1.15 + k * 2.3, y = 0.38 * Math.sin(k * 2.6), l = 0.66 * Math.pow(Math.sin(Math.PI * (0.1 + 0.86 * k)), 0.7); b.box(0, y, z, 0.034 - 0.018 * k, 0.026, 0.18, '#9a9d52', { rx: -Math.cos(k * 2.6) * 0.38, ao: 1 }); for (const s of [-1, 1]) b.cone(s * 0.01, y, z, 0.085, l, i % 2 ? C.palm : '#4aa04a', { ry: 0, rz: -s * 1.95, rx: 0.85, seg: 3, sz: 0.25, ao: 1, top: C.palmLight }); } });
  kind('flamingo', N(9), { hi: [0, 0.2], hop: 1.5, speed: 0.78, tumble: 0.75, lat: 15 }, b => { b.sphere(0, 0, 0, 0.25, C.flamingo, { sx: 0.72, sz: 1.25, seg: 12, top: '#ffc2d4', ao: 1 }); b.cone(0, -0.04, -0.42, 0.13, 0.32, '#ff7da4', { rx: -1.9, seg: 8, ao: 1 }); b.tube([[0, 0.08, 0.24], [0, 0.34, 0.42], [0, 0.58, 0.3], [0, 0.72, 0.4]], 0.045, '#ff9dbb', { steps: 10, seg: 6, ao: 1 }); b.sphere(0, 0.74, 0.44, 0.085, '#ff9dbb', { seg: 8, ao: 1 }); b.cone(0, 0.73, 0.5, 0.05, 0.17, '#2a2230', { rx: 2.05, seg: 6, ao: 1 }); for (const s of [-1, 1]) b.cyl(s * 0.07, -0.95, 0.02, 0.012, 0.012, 0.8, '#6c7178', { seg: 5, ao: 1 }); });
  kind('chair', N(6), { hi: [0, 0.2], hop: 1.1, speed: 0.62, tumble: 0.95, lat: 12 }, b => { b.rbox(0, 0.0, 0, 0.54, 0.1, 0.52, 0.045, '#2c4a5c', { ao: 1 }); b.rbox(0, 0.2, -0.27, 0.5, 0.6, 0.09, 0.04, '#345a6e', { rx: -0.14, ao: 1 }); b.box(0, 0.02, -0.29, 0.07, 0.3, 0.03, '#23262c', { ao: 1 }); b.cyl(0, -0.36, 0, 0.035, 0.035, 0.38, '#8d949c', { seg: 8, ao: 1 }); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; b.box(Math.sin(a) * 0.17, -0.4, Math.cos(a) * 0.17, 0.05, 0.045, 0.34, '#23262c', { ry: a, ao: 1 }); b.sphere(Math.sin(a) * 0.33, -0.43, Math.cos(a) * 0.33, 0.042, '#17181c', { seg: 6, ao: 1 }); } for (const s of [-1, 1]) { b.box(s * 0.31, 0.05, 0, 0.035, 0.22, 0.05, '#23262c', { ao: 1 }); b.rbox(s * 0.31, 0.26, 0.02, 0.07, 0.04, 0.3, 0.018, '#23262c', { ao: 1 }); } });
  kind('mortarboard', N(12), { hi: [0.8, 6], hop: 0, speed: 1.05, tumble: 1.1, lat: 20 }, b => { b.box(0, 0.08, 0, 0.56, 0.016, 0.56, '#1d2030', { ry: 0.785, ao: 1, top: '#333a55' }); b.cyl(0, -0.05, 0, 0.17, 0.18, 0.14, '#1d2030', { seg: 12, ao: 1 }); b.sphere(0, 0.1, 0, 0.022, C.lemon, { seg: 6, ao: 1 }); b.tube([[0, 0.1, 0], [0.2, 0.11, 0.05], [0.33, 0.02, 0.1], [0.36, -0.12, 0.12]], 0.013, C.lemon, { steps: 8, seg: 5, ao: 1 }); b.cone(0.36, -0.26, 0.12, 0.035, 0.15, C.lemon, { seg: 6, ao: 1 }); });
  kind('float', N(6), { hi: [0, 1.4], hop: 1.8, speed: 0.92, tumble: 0.7, lat: 14 }, b => { for (let i = 0; i < 8; i++) b.torus(0, 0, 0, 0.52, 0.19, i % 2 ? C.cream : C.orange, { arc: TAU / 8 + 0.01, seg: 5, ry: i / 8 * TAU, ao: 1 }); });
};
const moveJunk = (dt) => {
  const W = SSM.u.uWindDir.value, blow = smooth(inv(0.55, 0.9, now.wind)) * (1 - smooth(now.eye)), calm = smooth(inv(0.4, 0.9, now.eye)); gale += dt * (6 + SSM.u.uWind.value * 6.5) * (now.wind > 0.5 ? 1 : 0.2); const f = SSM.focus, L = 104, base = f.x * W.x + f.z * W.y, t = SSM.time;
  for (const J of junk) { const on = Math.max(blow, J.calm ? calm : 0); J.me.visible = on > 0.02; if (!J.me.visible) continue; const still = J.calm && calm > blow;
    for (let i = 0; i < J.L.length; i++) { const p = J.L[i]; let s = p.k < on * 1.02 ? p.s : 0; let x, y, z, rx, ry, rz;
      if (still) { /* paper in the quiet: a slow, swinging descent */
        const B = 34, dr = t * 0.22, wx = p.a * B * 7.3 + dr * W.x + Math.sin(t * 0.5 + p.p) * 0.9, wz = p.lat * B * 5.1 + dr * W.y + Math.cos(t * 0.43 + p.p) * 0.9; x = f.x + (((wx - f.x) % B) + B * 1.5) % B - B / 2; z = f.z + (((wz - f.z) % B) + B * 1.5) % B - B / 2; const H = 11, hy = ((p.y * H - t * 0.3 * (0.8 + 0.4 * p.a)) % H + H) % H; y = f.y + 0.05 + hy; s *= smooth(hy / 0.5) * smooth((H - hy) / 2) * smooth((B / 2 - Math.max(Math.abs(x - f.x), Math.abs(z - f.z))) / 3); rx = Math.sin(t * 0.9 + p.p) * 0.55; ry = p.p + t * 0.12 * p.ry; rz = Math.cos(t * 0.75 + p.p * 2) * 0.5; }
      else { const adv = p.a * L + gale * J.speed * (0.85 + 0.3 * p.y), rel = ((adv - base) % L + L * 1.5) % L - L / 2, ph = adv * 0.16 + p.p, side = p.lat * J.lat + Math.sin(ph * 0.7) * 2.2; const px = f.x + W.x * rel - W.y * side, pz = f.z + W.y * rel + W.x * side; x = px; z = pz; const g = Math.max(SSM.groundY(x, z, f.y + 3), SSM.layout.waterY);
        const lift = J.hop ? Math.abs(Math.sin(ph * 1.3)) * J.hop * (0.6 + 0.8 * p.y) : 0, fly = lerp(J.hi[0], J.hi[1], p.y * p.y) * (0.75 + 0.25 * Math.sin(ph)); y = g + 0.45 * p.s + lift + fly; s *= smooth((L / 2 - Math.abs(rel)) / 10); const tw = adv * J.tumble * 0.42; rx = tw * (J.hop ? 1 : p.rx) + p.p; ry = Math.atan2(W.x, W.y) + p.ry * 0.9 + tw * 0.12; rz = tw * 0.5 * p.rz; }
      const cd = SSM.camera.position.distanceTo(v1.set(x, y, z)); s *= smooth((cd - 1.4) / 2.6); m1.compose(v1, q1.setFromEuler(e1.set(rx, ry, rz, 'YXZ')), v2.set(s, s, s)); J.me.setMatrixAt(i, m1); }
    J.me.instanceMatrix.needsUpdate = true; }
};

/* ---------- build and update ---------- */
SSM.module({ name: 'sky', order: 5, label: 'Clouds', build() {
  const r = SSM.renderer, Q = SSM.qualityName; r.getContext().getExtension('EXT_color_buffer_float'); SSM.scene.fog = new T.Fog('#cfe0df', 60, 2500); SSM.scene.background = null; r.setClearColor(0x8fb0b8, 1);
  /* noise, painted once */
  const n2 = new T.WebGLRenderTarget(512, 512, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, depthBuffer: false }); drawQuad(shader(FRAG_N2, {}, { toneMapped: false }), n2);
  const n3 = new T.WebGL3DRenderTarget(64, 64, 64, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, wrapR: T.RepeatWrapping, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false }); n3.texture.wrapR = T.RepeatWrapping; const nm = shader(FRAG_N3, { uZ: { value: 0 } }, { toneMapped: false }); for (let z = 0; z < 64; z++) { nm.uniforms.uZ.value = (z + 0.5) / 64; drawQuad(nm, n3, z); }
  const [pw, ph] = Q === 'low' ? [1024, 384] : Q === 'high' ? [3072, 896] : [2048, 640]; SLICES = 64;
  for (let i = 0; i < 3; i++) panos.push(new T.WebGLRenderTarget(pw, ph, { type: T.HalfFloatType, wrapS: T.RepeatWrapping, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: false }));
  panoMat = shader(FRAG_PANO, { tV: { value: n3.texture }, tN: { value: n2.texture }, uL: { value: new T.Vector3() }, uCl: { value: new T.Vector4() }, uDrift: { value: new T.Vector4() }, uTow: { value: TOWERS.map(w => new T.Vector4(...w)) } }, { toneMapped: false });
  /* the dome, twice: once for the eye and once for reflections */
  const mk = (env) => ({ tA: { value: null }, tB: { value: null }, tN: { value: n2.texture }, uMix: { value: 0 }, uT: { value: 0 }, uEnv: { value: env }, uHazeK: { value: 6 }, uStars: { value: 0 }, uBow: { value: 0 }, uPower: SSM.u.uPower, uSpin: { value: 0 }, uSun: { value: new T.Vector3() }, uMoon: { value: new T.Vector3() }, uZen: { value: new T.Vector3() }, uMid: { value: new T.Vector3() }, uGlow: { value: new T.Vector3() }, uLit: { value: new T.Vector3() }, uShade: { value: new T.Vector3() }, uGround: { value: new T.Vector3() }, uDisc: { value: new T.Vector3() }, uFlashC: { value: new T.Vector3(0.72, 0.9, 1) }, uKey: { value: new T.Vector3() }, uW: { value: new T.Vector4() }, uBolt: { value: new T.Vector4() }, uDrift: { value: new T.Vector4() }, uCirr: { value: new T.Vector2() }, ssmFog: { value: FOG } });
  U = mk(0); Uenv = mk(1); const dm = (u, o) => new T.ShaderMaterial(Object.assign({ vertexShader: VERT_DOME, fragmentShader: FRAG_DOME, uniforms: u, side: T.BackSide, depthWrite: false, fog: false }, o));
  dome = new T.Mesh(new T.IcosahedronGeometry(1, 3), dm(U)); dome.frustumCulled = false; dome.renderOrder = 900; dome.name = 'sky'; dome.matrixAutoUpdate = false; SSM.scene.add(dome);   /* drawn after solid things, so hidden sky costs nothing */
  envScene = new T.Scene(); const ed = new T.Mesh(dome.geometry, dm(Uenv, { depthTest: false, toneMapped: false })); ed.frustumCulled = false; envScene.add(ed);
  const es = Q === 'low' ? 64 : Q === 'high' ? 256 : 128; cubeRT = new T.WebGLCubeRenderTarget(es, { type: T.HalfFloatType, generateMipmaps: false }); cubeCam = new T.CubeCamera(0.1, 10, cubeRT); pmrem = new T.PMREMGenerator(r);
  /* lights */
  hemi = new T.HemisphereLight(0xffffff, 0x888888, 0.5); sun = new T.DirectionalLight(0xffffff, 4); far = new T.DirectionalLight(0xffffff, 4); sun.castShadow = far.castShadow = true; sun.name = 'sun'; sun.shadow.autoUpdate = false; far.name = 'sun (city shadow map only)'; SSM.scene.add(sun, sun.target, far, far.target, hemi); sky.sun = sun; sizeShadows();
  /* tell core.js which of the two shadow maps is about to be drawn, because they need different amounts of detail */
  for (const l of [sun, far]) { const aim = l.shadow.updateMatrices; l.shadow.updateMatrices = function (q) { SSM.mapShadows(l === far); aim.call(this, q); }; }
  makeRain(); makeBolts(); makeJunk(); sky.ready = true; apply(); makePost(); if (grade) grade.material.uniforms.tN.value = n2.texture;
  SSM.on('ready', () => { farDue = true; });
}, update(dt, t, wdt) {
  let moving = false; for (const k in tween) { const w = tween[k]; w.t += wdt; const p = smooth(w.t / w.d); now[k] = lerp(w.a, w.b, p); if (w.t >= w.d) { now[k] = w.b; delete tween[k]; } moving = true; }
  if (moving) envDue = true;
  const storm = now.storm, W = SSM.u.uWindDir.value, gust = 0.72 + 0.28 * Math.sin(t * 0.9) * Math.sin(t * 0.37 + 1) + 0.2 * Math.sin(t * 2.3 + Math.sin(t * 0.7) * 2) * now.wind; SSM.u.uWind.value = clamp((0.08 + 3 * Math.pow(clamp(now.wind), 1.25)) * gust * (now.wind > 0.02 ? 1 : 0.5), 0, 3);
  const cs = (0.004 + 0.02 * now.wind + 0.05 * storm) * dt; drift.x -= W.x * cs; drift.z -= W.y * cs; drift.y += dt * 0.10; spin += dt * (0.010 + 0.012 * now.wall) * (now.eye > 0.5 ? 0.45 : 1); cirr += dt * 0.0006;
  /* storms bring their own lightning, never closer together than two seconds */
  nextBolt -= dt; if (nextBolt <= 0) { if (sky.autoLightning && storm > 0.6 && now.eye < 0.3) { strike({ power: 0.55 + 0.45 * boltRng() }); nextBolt = 2.4 + boltRng() * 7.5 / (0.4 + storm); } else nextBolt = 1.5; }
  glint(dt); apply();
  for (const u of [U, Uenv]) { u.uT.value = t; u.uSpin.value = spin; u.uDrift.value.set(-drift.x, -drift.z, drift.y, 0); u.uCirr.value.set(cirr, cirr * 0.4); u.uBolt.value.set(boltDir.x, boltDir.y, boltDir.z, sky.flash * sky.flashScale); }
  { const k = lerp(0.4, 0.85, now.eye); paper.emissive.setRGB(P.hor[0] * k, P.hor[1] * k, P.hor[2] * k); } moveRain(dt, wdt); moveJunk(dt);
} });
})();
