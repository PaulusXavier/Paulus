/* Esfera de energia adaptada de OpenUltron (github.com/codeWithNitish01/OpenUltron), licença Apache 2.0: ver LICENSE-esfera.txt. Modificada para o Paulus (empacotada, cores por estado). */
(()=>{var it=Object.defineProperty;var ut=(o,a,t)=>a in o?it(o,a,{enumerable:!0,configurable:!0,writable:!0,value:t}):o[a]=t;var m=(o,a,t)=>ut(o,typeof a!="symbol"?a+"":a,t);var ct=["morph","ring","spin","flow","fire","pulse","heat","ember","ripple","glitch","bright","core","effort","energy","flush","scatter"],Y=Object.fromEntries(ct.map((o,a)=>[o,a])),$={idle:[0,0,.35,.1,.1,.5,0,0,0,0,.85,.15,0,.05,0,0],wake:[.04,0,.7,.2,.35,1,.15,0,.3,0,1.15,.45,0,.6,1,0],listen:[.08,0,.45,.2,.2,.8,.05,0,1,0,1,.3,0,.2,0,.12],easy:[.4,0,.6,.35,.25,1,.12,0,0,0,1,.35,1,.3,0,0],normal:[.7,0,1,.6,.5,1.6,.35,.15,0,0,1.1,.5,2,.55,0,0],hard:[1,0,2,1.1,.97,2.8,.95,1,0,0,1.3,1,3,.8,0,0],tool:[.35,.9,1.2,.8,.45,2,.35,0,0,0,1.1,.55,0,.45,0,0],speak:[.62,0,.8,.5,.6,1.6,.3,.1,0,0,1.15,.6,0,.6,0,0],success:[.04,0,.6,.3,.3,1,.2,0,0,0,1.3,.7,0,.8,.6,0],error:[.2,0,.2,.1,.05,.3,0,0,0,1,.7,.1,0,0,0,1]};var j=class{constructor(a=.32){this.tau=a;m(this,"v",Float32Array.from($.idle))}step(a,t){let e=$[a],r=1-Math.exp(-Math.max(0,Math.min(t,.25))/this.tau);for(let s=0;s<this.v.length;s++)this.v[s]+=(e[s]-this.v[s])*r;return this.v}get(a){return this.v[Y[a]]}};var ht=[["idle",2.6],["wake",1.6],["listen",2.6],["easy",2.4],["normal",2.4],["hard",3.2],["tool",2.6],["speak",3],["success",1.8],["error",2]],wt=ht.reduce((o,[,a])=>o+a,0);var G=Math.PI*2,tt=24.2,lt=288e3/(1080*1080),pt=12e3/(1080*1080),mt=`#version 300 es
precision highp float;
layout(location=0) in vec4 a0;
layout(location=1) in vec4 a1;
layout(location=2) in vec4 a2;
uniform int uKind;            // 0 grains, 1 dust, 2 embers
uniform float uTh, uPhi, uYaw, uPitch, uRingAng, uSwirl, uTime, uVl, uAmp, uWk, uBreathe;
uniform float uMorph, uRing, uHeat, uBright, uRipple, uScatter, uEnergy, uFlush, uEmber, uEmberPhase;
uniform float uR, uGain, uPS;
uniform vec2 uC, uRes;
out vec4 vW;

const float TAU = 6.28318530718;
const float PI = 3.14159265359;

float sstep(float x) { x = clamp(x, 0.0, 1.0); return x * x * x * (x * (6.0 * x - 15.0) + 10.0); }

vec3 rot(vec3 p, float yaw, float pitch) {
  float x1 = p.x * cos(yaw) + p.z * sin(yaw);
  float z1 = -p.x * sin(yaw) + p.z * cos(yaw);
  float y2 = p.y * cos(pitch) - z1 * sin(pitch);
  float z2 = p.y * sin(pitch) + z1 * cos(pitch);
  return vec3(x1, y2, z2);
}

// coherent fold: flatten into a sail, twist, curl into a crescent, sweep
vec3 warp(vec3 p, float phi, float T, float th) {
  float ax = cos(th * 2.0 + 0.6), az = sin(th * 2.0 + 0.6);
  float d = p.x * ax + p.z * az;
  float k = 1.0 - 0.5 * T;
  float x = p.x - d * ax * (1.0 - k), y = p.y, z = p.z - d * az * (1.0 - k);
  float a = T * (2.6 * y + 1.1 * sin(phi + 1.8 * x));
  float ca = cos(a), sa = sin(a);
  float x2 = x * ca + z * sa; z = -x * sa + z * ca; x = x2;
  float b = T * (1.5 * sin(phi + 1.4 * y) + 0.9 * x);
  float cb = cos(b), sb = sin(b);
  x2 = x * cb - y * sb; y = x * sb + y * cb; x = x2;
  x = x + T * 0.42 * sin(1.3 * y + phi + 0.7 * z);
  y = y + T * 0.22 * sin(1.1 * z - phi + x);
  z = z + T * 0.42 * sin(1.2 * x + phi * 2.0 + 0.5);
  return vec3(x, y, z);
}

vec3 scatterf(vec3 p, float phi, float s) {
  float dx = sin(3.1 * p.y + 1.7 * p.z + phi) + 0.5 * sin(7.3 * p.z - 5.1 * p.x + 2.0 * phi);
  float dy = sin(2.7 * p.z + 2.3 * p.x - phi) + 0.5 * sin(6.7 * p.x + 4.3 * p.y - phi);
  float dz = sin(3.3 * p.x + 1.9 * p.y + 0.5 * phi) + 0.5 * sin(5.9 * p.y - 6.1 * p.z + phi);
  return p + s * 0.22 * vec3(dx, dy, dz);
}

void place(vec3 P, float w) {
  float pp = 3.4 / (3.4 - P.z);
  vec2 s = uC + P.xy * uR * pp;
  gl_Position = vec4(s.x / uRes.x * 2.0 - 1.0, 1.0 - s.y / uRes.y * 2.0, 0.0, 1.0);
  gl_PointSize = uPS;
  if (w <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}

void main() {
  float th = uTh;
  if (uKind == 1) {               // drifting dust inside the cloud
    float dr = a0.x, dth = a0.y, dph = a0.z, dsp = a0.w;
    float ph = dph + dsp * th * 2.0;
    vec3 P = rot(vec3(dr * sin(dth) * cos(ph), dr * cos(dth), dr * sin(dth) * sin(ph)), uYaw, uPitch);
    float w = (0.12 + 0.12 * uAmp) * uBright * uGain;
    vW = vec4(w, 0.0, 0.0, 0.0);
    place(P, w);
    return;
  }
  if (uKind == 2) {               // embers flung out of a molten core
    float dth = a0.y, dph = a0.z, eph = a1.x, ereach = a1.y;
    float u = fract(eph + uEmberPhase);
    float er = 0.2 + u * ereach * (0.55 + 0.35 * uEmber);
    vec3 P = rot(vec3(sin(dth) * cos(dph) * er, cos(dth) * er - u * u * 0.25, sin(dth) * sin(dph) * er), uYaw * 0.5, uPitch);
    float w = uEmber * pow(4.0 * u * (1.0 - u), 1.2) * pow(1.0 - u, 0.5) * 0.9 * uGain;
    vW = vec4(w, 0.0, 0.0, 0.0);
    place(P, w);
    return;
  }
  vec3 bd = a0.xyz;
  float bdep = a0.w, pbright = a1.x, lag = a1.y, lagw = a1.z, s0 = a1.w;
  float even = a2.x, rdelay = a2.y, vv = a2.z, uu = a2.w;
  float T = uMorph;
  float ripple = uRipple * (0.25 + uVl);
  float nzb = 0.10 * sin(2.1 * bd.x + 1.3 * bd.y + th * 3.0) * cos(1.7 * bd.z - 2.0 * th * 3.0)
    + 0.065 * sin(3.3 * bd.y - 2.2 * bd.z + 2.0 * th * 4.0 + 1.0)
    + 0.045 * sin(4.1 * bd.z + 2.7 * bd.x - 3.0 * th * 3.0)
    + 0.10 * (1.0 - 0.6 * T) * cos(5.0 * atan(bd.z, bd.x) + 2.0 * th + 1.3 * bd.y) * (1.0 - bd.y * bd.y)
    + 0.04 * (1.0 - 0.6 * T) * cos(3.0 * acos(clamp(bd.y, -1.0, 1.0)) - th)
    + ripple * 0.05 * sin(6.0 * bd.y + 4.0 * bd.x + uTime * 9.0)
    + ripple * 0.03 * sin(8.0 * bd.z - 5.0 * bd.y - uTime * 12.0);
  if (uWk >= 0.0) nzb += 0.12 * sin(PI * uWk) * sin(10.0 * bd.y - uWk * 20.0);
  float br = 0.86 * (1.0 + nzb + 0.02 * uBreathe + 0.06 * uAmp) * (1.0 - bdep);
  vec3 p = bd * br;
  float phi = uPhi - lag * (0.12 + 0.55 * T);       // lagging grains trail behind as streaks
  p = warp(p, phi, T * (0.85 + 0.3 * lagw), th);
  if (uScatter > 0.001) p = scatterf(p, uPhi, uScatter * (0.45 + 0.9 * lagw));
  // tool: the dust gathers into two counter-rotating gyroscope rings
  float ri = sstep(uRing * 1.5 - rdelay * 0.5);
  if (uRing > 0.001) {
    float ang = TAU * s0 + uRingAng * (even > 0.5 ? 1.0 : -1.0) - lag * 0.6;
    float rr = 1.08 + 0.035 * vv;
    vec3 g = even > 0.5 ? vec3(rr * cos(ang), 0.025 * uu, rr * sin(ang)) : vec3(rr * cos(ang), rr * sin(ang), 0.025 * uu);
    p = mix(p, g, ri);
  }
  vec3 P = rot(p, uYaw, uPitch);
  float depth = clamp((P.z + 1.2) / 2.4, 0.0, 1.0);
  // light from the upper left: warm lit side, crimson rim on the shadow side
  vec3 n = rot(bd, uYaw, uPitch);
  float lit = clamp(-0.55 * n.x - 0.5 * n.y + 0.67 * n.z, 0.0, 1.0);
  float shadow = clamp(0.6 * n.x + 0.45 * n.y - 0.2 * n.z, 0.0, 1.0) * pow(1.0 - abs(n.z), 1.5);
  float solid = 1.0 - 0.65 * T;
  float w = (0.05 + 0.75 * pow(lit, 1.4) * solid + 0.35 * depth * depth * (1.0 - solid)) * (0.55 + 0.45 * pbright);
  w *= (1.0 - 0.55 * lag * T) * uBright * (1.0 + 0.5 * uAmp + 0.35 * uHeat) * 0.62;
  // amber swirl through the core as Ultron works, or a flush over the whole surface
  float en = uEnergy * (1.0 + 0.8 * uAmp);
  float r_ = length(P.xy), a_ = atan(P.y, P.x);
  float arms = 0.5 + 0.5 * cos(2.0 * a_ + 5.5 * r_ - TAU * uSwirl + 0.8 * sin(3.0 * r_ - th));
  float ew = en * exp(-pow(r_ / (0.62 + 0.18 * T), 2.0)) * arms * arms * arms * (0.35 + 0.65 * depth);
  ew += uFlush * (0.25 + 0.75 * lit) * (0.5 + 0.5 * sin(4.0 * bd.y - 3.0 * bd.x + 6.0 * th));
  ew *= (0.55 + 0.45 * pbright) * 1.6 * (1.0 - 0.4 * lag * T);
  float rim = (shadow * 0.55 + 0.25 * pow(1.0 - abs(n.z), 5.0)) * (1.0 - ri) * (1.0 + 1.5 * ripple) * 0.5;
  vW = vec4(w, 0.0, rim, ew) * uGain;
  place(P, 1.0);
}`,et=`#version 300 es
precision highp float;
in vec4 vW;
out vec4 o;
void main() { o = vW; }`,ft=`#version 300 es
precision highp float;
layout(location=0) in vec4 a;
uniform vec2 uRes;
uniform float uPS;
out vec4 vW;
void main() {
  gl_Position = vec4(a.x / uRes.x * 2.0 - 1.0, 1.0 - a.y / uRes.y * 2.0, 0.0, 1.0);
  gl_PointSize = uPS;
  vW = vec4(a.z, a.w, 0.0, 0.0);
}`,J=`#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,bt=`#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uT;
out vec4 o;
void main() { o = texture(uT, vUv); }`,dt=`#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uT;
uniform vec2 uDir;     // one texel step along the blur axis
uniform float uSigma;  // in texels
out vec4 o;
void main() {
  float step = max(1.0, uSigma / 3.0);
  vec4 acc = vec4(0.0);
  float tot = 0.0;
  for (int i = -7; i <= 7; i++) {
    float x = float(i) * step;
    float w = exp(-0.5 * x * x / (uSigma * uSigma));
    acc += texture(uT, vUv + uDir * x) * w;
    tot += w;
  }
  o = acc / tot;
}`,gt=`#version 300 es
precision highp float;
uniform sampler2D uA, uM, uW;
uniform vec2 uRes, uC;
uniform float uR, uSC, uHeat, uCore, uBreathe, uAmp, uGlitch, uTime, uWakeU, uDoneU;
uniform vec2 uHue;     // cos / sin of the hue turn toward the accent colour
out vec4 o;

vec3 ramp(float v) {
  const vec3 c0 = vec3(0.0), c1 = vec3(70.0, 3.0, 6.0), c2 = vec3(190.0, 16.0, 18.0),
             c3 = vec3(255.0, 60.0, 40.0), c4 = vec3(255.0, 150.0, 110.0), c5 = vec3(255.0, 238.0, 228.0);
  if (v < 0.18) return mix(c0, c1, v / 0.18);
  if (v < 0.42) return mix(c1, c2, (v - 0.18) / 0.24);
  if (v < 0.68) return mix(c2, c3, (v - 0.42) / 0.26);
  if (v < 0.86) return mix(c3, c4, (v - 0.68) / 0.18);
  return mix(c4, c5, clamp((v - 0.86) / 0.14, 0.0, 1.0));
}

float sstep(float x) { x = clamp(x, 0.0, 1.0); return x * x * x * (x * (6.0 * x - 15.0) + 10.0); }

float shockAt(float d, float imp, float strength) {
  if (imp < 0.0 || imp > 1.0) return 0.0;
  float rad = (1.0 + 1.4 * sstep(imp)) * uR;
  float dd = d - rad;
  float wdt = 6.0 * uSC + 20.0 * uSC * imp;
  return strength * pow(1.0 - imp, 1.5) * exp(-(dd / wdt) * (dd / wdt));
}

// p in top-left pixel coordinates
vec3 colorAt(vec2 p) {
  vec2 uv = vec2(p.x, uRes.y - p.y) / uRes;
  vec4 A = texture(uA, uv), M = texture(uM, uv), W = texture(uW, uv);
  float I = 1.3 * A.r + 0.45 * M.r + 3.0 * A.g + 4.0 * M.g + 0.08 * (W.r + W.g);
  vec2 d = p - uC;
  float rr2 = dot(d, d) / (uR * uR);
  I += (0.12 + 0.6 * uCore + 0.06 * uBreathe) * exp(-rr2 / (0.010 + 0.008 * uHeat)) * 2.6;
  I += (0.2 + 0.4 * uCore) * exp(-rr2 / 0.35) * 0.9;
  float v = 1.0 - exp(-I * 0.55 * (1.0 + 1.3 * uHeat));
  vec3 rgb = ramp(v);
  float rimI = A.b * 1.4 + M.b * 3.0;
  rgb += (1.0 - exp(-rimI * 0.35)) * vec3(205.0, 18.0, 42.0);
  float eI = A.a * 2.2 + M.a * 1.8;
  rgb += (1.0 - exp(-eI * 0.45)) * vec3(255.0, 165.0, 55.0);
  rgb += (1.0 - exp(-eI * 0.10)) * vec3(120.0, 110.0, 80.0);
  float dist = sqrt(dot(d, d));
  rgb += (shockAt(dist, uWakeU, 1.0) + shockAt(dist, uDoneU, 1.3)) * vec3(255.0, 110.0, 90.0);
  float haze = exp(-rr2 / 2.4);
  rgb += vec3(28.0 * haze * (1.0 + 0.6 * uAmp + 0.8 * uHeat), 2.0 * haze + 6.0 * uHeat * haze, 4.0 * haze);
  return rgb;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec3 rgb;
  float gl = uGlitch;
  if (gl > 0.01) {
    // error: glitch bands, colour split, flicker
    float shift = (sin(p.y / (37.0 * uSC) + uTime * 5.0) * 0.6 + sin(p.y / (11.0 * uSC) - uTime * 3.0) * 0.4) * 10.0 * uSC * gl;
    vec2 q = vec2(p.x + shift, p.y);
    rgb = colorAt(q);
    rgb.r = colorAt(q - vec2(floor(gl * 4.0 * uSC + 0.5), 0.0)).r;
    rgb *= 1.0 - gl * (0.22 + 0.06 * sin(uTime * 6.0));
    float grey = (rgb.r + rgb.g + rgb.b) / 3.0;
    rgb = rgb * (1.0 - 0.3 * gl) + grey * vec3(1.1, 0.35, 0.45) * 0.3 * gl;
  } else {
    rgb = colorAt(p);
  }
  vec3 c = clamp(rgb / 255.0, 0.0, 1.0);
  if (uHue.y != 0.0) {  // turn the hue toward the accent (YIQ rotation), keeping brightness
    mat3 toYiq = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);
    mat3 toRgb = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);
    vec3 yiq = toYiq * c;
    yiq.yz = vec2(yiq.y * uHue.x - yiq.z * uHue.y, yiq.y * uHue.y + yiq.z * uHue.x);
    c = clamp(toRgb * yiq, 0.0, 1.0);
  }
  float a = max(c.r, max(c.g, c.b));
  o = vec4(c, a);     // premultiplied: glow lies over the HUD
}`;function rt(o){let a=o>>>0;return()=>{a=a+1831565813>>>0;let t=a;return t=Math.imul(t^t>>>15,t|1),t^=t+Math.imul(t^t>>>7,t|61),((t^t>>>14)>>>0)/4294967296}}function B(o){let a=Math.max(1e-9,o());return Math.sqrt(-2*Math.log(a))*Math.cos(G*o())}var at=o=>(o=Math.min(1,Math.max(0,o)),o*o*o*(o*(6*o-15)+10));function nt(o){let a=parseInt(o.replace("#","").slice(0,6),16),t=(a>>16&255)/255,e=(a>>8&255)/255,r=(a&255)/255,s=.596*t-.274*e-.322*r,n=.211*t-.523*e+.312*r;return Math.atan2(n,s)}var vt=nt("#ff2a1f");function xt(o){let t=new Float32Array(690);for(let i=0;i<230;i++){let h=.25+.72*Math.pow(o(),.6),c=Math.acos(o()*2-1),l=o()*G;t.set([h*Math.sin(c)*Math.cos(l),h*Math.cos(c),h*Math.sin(c)*Math.sin(l)],i*3)}let e=new Set,r=[];for(let i=0;i<230;i++){let h=[];for(let c=0;c<230;c++)c!==i&&h.push([Math.hypot(t[c*3]-t[i*3],t[c*3+1]-t[i*3+1],t[c*3+2]-t[i*3+2]),c]);h.sort((c,l)=>c[0]-l[0]);for(let[c,l]of h.slice(0,3)){let d=Math.min(i,l)*230+Math.max(i,l);c<.45&&!e.has(d)&&(e.add(d),r.push(Math.min(i,l),Math.max(i,l)))}}let s=r.length/2,n=i=>Float32Array.from({length:s},i);return{NN:230,NE:s,pos:t,edges:Uint16Array.from(r),off:n(o),spd:n(()=>1+Math.floor(o()*3)),rank:n(o),bend:n(()=>B(o)*.18),dir:n(()=>o()<.5?0:1),seed:Float32Array.from({length:230},()=>o()*G),jit:Float32Array.from({length:230*3},()=>B(o))}}function Mt(o,a,t,e,r){let s=o*Math.cos(e)+t*Math.sin(e),n=-o*Math.sin(e)+t*Math.cos(e);return[s,a*Math.cos(r)-n*Math.sin(r),a*Math.sin(r)+n*Math.cos(r)]}function yt(o,a,t,e,r,s){if(r<1e-4)return[o,a,t];let n=Math.cos(s*2+.6),i=Math.sin(s*2+.6),h=o*n+t*i,c=1-.5*r;o-=h*n*(1-c),t-=h*i*(1-c);let l=r*(2.6*a+1.1*Math.sin(e+1.8*o));[o,t]=[o*Math.cos(l)+t*Math.sin(l),-o*Math.sin(l)+t*Math.cos(l)];let d=r*(1.5*Math.sin(e+1.4*a)+.9*o);return[o,a]=[o*Math.cos(d)-a*Math.sin(d),o*Math.sin(d)+a*Math.cos(d)],o+=r*.42*Math.sin(1.3*a+e+.7*t),a+=r*.22*Math.sin(1.1*t-e+o),t+=r*.42*Math.sin(1.2*o+e*2+.5),[o,a,t]}function At(o,a,t,e,r){let s=Math.sin(3.1*a+1.7*t+e)+.5*Math.sin(7.3*t-5.1*o+2*e),n=Math.sin(2.7*t+2.3*o-e)+.5*Math.sin(6.7*o+4.3*a-e),i=Math.sin(3.3*o+1.9*a+.5*e)+.5*Math.sin(5.9*a-6.1*t+e);return[o+r*.22*s,a+r*.22*n,t+r*.22*i]}var K=class o{constructor(a,t,e){m(this,"gl");m(this,"grainProg");m(this,"pointProg");m(this,"copyProg");m(this,"blurProg");m(this,"compProg");m(this,"grainVao");m(this,"dustVao");m(this,"pointVao");m(this,"quadVao");m(this,"pointBuf");m(this,"pointData",new Float32Array(4*12e4));m(this,"nGrains");m(this,"nDust");m(this,"targets",{});m(this,"size",0);m(this,"web",xt(rt(7)));m(this,"uni",new Map);m(this,"yaw",0);m(this,"field",0);m(this,"pulse",0);m(this,"ringspin",0);m(this,"swirl",0);m(this,"lost",!1);this.gl=t,a.addEventListener("webglcontextlost",()=>{this.lost=!0}),this.grainProg=this.program(mt,et),this.pointProg=this.program(ft,et),this.copyProg=this.program(J,bt),this.blurProg=this.program(J,dt),this.compProg=this.program(J,gt);let r=rt(11);this.nGrains=e;let s=new Float32Array(e*12);for(let i=0;i<e;i++){let h=B(r),c=B(r),l=B(r),d=Math.hypot(h,c,l)||1;h/=d,c/=d,l/=d,s.set([h,c,l,Math.pow(r(),3)*.1,Math.pow(r(),2)*.9+.1,Math.pow(r(),3),r(),r(),i%2===0?1:0,r(),B(r),B(r)],i*12)}this.grainVao=this.vao(s,[4,4,4]),this.nDust=Math.round(e/24);let n=new Float32Array(this.nDust*12);for(let i=0;i<this.nDust;i++)n.set([Math.sqrt(r()),Math.acos(r()*2-1),r()*G,r()<.5?-1:1,r(),.6+r()*1.1,0,0,0,0,0,0],i*12);this.dustVao=this.vao(n,[4,4,4]),this.pointBuf=t.createBuffer(),this.pointVao=t.createVertexArray(),t.bindVertexArray(this.pointVao),t.bindBuffer(t.ARRAY_BUFFER,this.pointBuf),t.bufferData(t.ARRAY_BUFFER,this.pointData.byteLength,t.DYNAMIC_DRAW),t.enableVertexAttribArray(0),t.vertexAttribPointer(0,4,t.FLOAT,!1,16,0),this.quadVao=t.createVertexArray(),t.bindVertexArray(null)}static create(a,t=96e3){let e=r=>{let s=r.getContext("webgl2",{premultipliedAlpha:!0,alpha:!0,antialias:!1});return s&&s.getExtension("EXT_color_buffer_float")?s:null};try{let r=document.createElement("canvas");r.width=r.height=64;let s=e(r);if(!s)return null;let n=new o(r,s,64);n.target("probe",8,8),n.dispose(),s.getExtension("WEBGL_lose_context")?.loseContext();let i=e(a);return i?new o(a,i,t):null}catch(r){return console.warn("[ultron] neural orb unavailable:",r.message),null}}get contextLost(){return this.lost||this.gl.isContextLost()}program(a,t){let e=this.gl,r=(n,i)=>{let h=e.createShader(n);if(e.shaderSource(h,i),e.compileShader(h),!e.getShaderParameter(h,e.COMPILE_STATUS))throw new Error(e.getShaderInfoLog(h)||"shader");return h},s=e.createProgram();if(e.attachShader(s,r(e.VERTEX_SHADER,a)),e.attachShader(s,r(e.FRAGMENT_SHADER,t)),e.linkProgram(s),!e.getProgramParameter(s,e.LINK_STATUS))throw new Error(e.getProgramInfoLog(s)||"link");return s}vao(a,t){let e=this.gl,r=e.createVertexArray();e.bindVertexArray(r);let s=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,s),e.bufferData(e.ARRAY_BUFFER,a,e.STATIC_DRAW);let n=t.reduce((h,c)=>h+c,0)*4,i=0;return t.forEach((h,c)=>{e.enableVertexAttribArray(c),e.vertexAttribPointer(c,h,e.FLOAT,!1,n,i),i+=h*4}),e.bindVertexArray(null),r}u(a,t){let e=this.uni.get(a);return e||this.uni.set(a,e=new Map),e.has(t)||e.set(t,this.gl.getUniformLocation(a,t)),e.get(t)}set(a,t){let e=this.gl;for(let[r,s]of Object.entries(t)){let n=this.u(a,r);Array.isArray(s)?e.uniform2f(n,s[0],s[1]):e.uniform1f(n,s)}}target(a,t,e){let r=this.gl,s=this.targets[a];if(s&&s.w===t&&s.h===e)return s;s&&(r.deleteFramebuffer(s.fb),r.deleteTexture(s.tex));let n=r.createTexture();r.bindTexture(r.TEXTURE_2D,n),r.texImage2D(r.TEXTURE_2D,0,r.RGBA16F,t,e,0,r.RGBA,r.HALF_FLOAT,null),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_MIN_FILTER,r.LINEAR),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_MAG_FILTER,r.LINEAR),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_WRAP_S,r.CLAMP_TO_EDGE),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_WRAP_T,r.CLAMP_TO_EDGE);let i=r.createFramebuffer();if(r.bindFramebuffer(r.FRAMEBUFFER,i),r.framebufferTexture2D(r.FRAMEBUFFER,r.COLOR_ATTACHMENT0,r.TEXTURE_2D,n,0),r.checkFramebufferStatus(r.FRAMEBUFFER)!==r.FRAMEBUFFER_COMPLETE)throw new Error("float target unsupported");return this.targets[a]={fb:i,tex:n,w:t,h:e}}pass(a,t,e,r,s){let n=this.gl;n.bindFramebuffer(n.FRAMEBUFFER,e?e.fb:null),n.viewport(0,0,r,s),n.useProgram(a),n.activeTexture(n.TEXTURE0),n.bindTexture(n.TEXTURE_2D,t.tex),n.uniform1i(this.u(a,"uT"),0),n.bindVertexArray(this.quadVao),n.drawArrays(n.TRIANGLES,0,3)}blur(a,t,e,r){this.gl.useProgram(this.blurProg),this.set(this.blurProg,{uSigma:r,uDir:[1/a.w,0]}),this.pass(this.blurProg,a,t,t.w,t.h),this.set(this.blurProg,{uSigma:r,uDir:[0,1/a.h]}),this.pass(this.blurProg,t,e,e.w,e.h)}render(a){let t=this.gl;if(this.contextLost)return;let e=t.drawingBufferWidth;if(e<8)return;this.size=e;let r=e/1080,s=a.params,n=L=>s[Y[L]],i=n("morph"),h=n("ring"),c=n("heat"),l=Math.min(Math.max(a.dt,0),.1);this.yaw+=n("spin")*.55*l,this.field+=n("flow")*.32*l,this.pulse+=n("pulse")*l,this.ringspin+=h*1.2*l,this.swirl+=n("spin")*.3*l;let d=a.t,_=G*d/tt,f=Math.min(1,Math.max(0,a.amp)),A=Math.min(1,Math.max(0,a.listen)),R=Math.sin(10*_),O=a.sinceWake>=0&&a.sinceWake<=.6?a.sinceWake/.6:-1,U=O>=0?Math.sin(Math.PI*O)*.12:0,y=a.sinceDone,w=y>=0&&y<1.7?at(y/.18)*Math.exp(-Math.max(0,y-.18)/.35):0,g=e*.24*(1+.02*R+.1*f+U+.04*c-.05*w),v=e/2,I=.42+.12*Math.sin(_),C=G*this.field,H=this.target("acc",e,e),E=Math.max(2,e>>1),M=Math.max(1,e>>2),X=this.target("half",E,E),W=this.target("halfTmp",E,E),V=this.target("halfBlur",E,E),u=this.target("quarter",M,M),p=this.target("quarterTmp",M,M),b=this.target("quarterBlur",M,M);t.bindFramebuffer(t.FRAMEBUFFER,H.fb),t.viewport(0,0,e,e),t.clearColor(0,0,0,0),t.clear(t.COLOR_BUFFER_BIT),t.enable(t.BLEND),t.blendFunc(t.ONE,t.ONE);let x=this.grainProg;t.useProgram(x),this.set(x,{uTh:_,uPhi:C,uYaw:this.yaw,uPitch:I,uRingAng:this.ringspin*G,uSwirl:this.swirl,uTime:d,uVl:A,uAmp:f,uWk:O,uBreathe:R,uMorph:i,uRing:h,uHeat:c,uBright:n("bright"),uRipple:n("ripple"),uScatter:n("scatter"),uEnergy:n("energy"),uFlush:n("flush"),uEmber:n("ember"),uEmberPhase:16*d/tt,uR:g,uPS:1,uC:[v,v],uRes:[e,e],uGain:lt/(this.nGrains/(e*e))}),t.uniform1i(this.u(x,"uKind"),0),t.bindVertexArray(this.grainVao),t.drawArrays(t.POINTS,0,this.nGrains),t.bindVertexArray(this.dustVao),t.uniform1i(this.u(x,"uKind"),1),this.set(x,{uGain:pt/(this.nDust/(e*e))}),t.drawArrays(t.POINTS,0,this.nDust),n("ember")>.01&&(t.uniform1i(this.u(x,"uKind"),2),this.set(x,{uGain:Math.sqrt(12e3/this.nDust)}),t.drawArrays(t.POINTS,0,this.nDust));let T=this.buildWeb(a,{th:_,phi:C,pitch:I,R:g,C:v,S:e,amp:f,flash:w,morph:i,ring:h,heat:c});T>0&&(t.useProgram(this.pointProg),this.set(this.pointProg,{uRes:[e,e],uPS:1}),t.bindVertexArray(this.pointVao),t.bindBuffer(t.ARRAY_BUFFER,this.pointBuf),t.bufferSubData(t.ARRAY_BUFFER,0,this.pointData,0,T*4),t.drawArrays(t.POINTS,0,T)),t.disable(t.BLEND),this.pass(this.copyProg,H,X,E,E),this.blur(X,W,V,5.5*r/2),this.pass(this.copyProg,X,u,M,M),this.blur(u,p,b,10*r);let P=this.compProg;t.bindFramebuffer(t.FRAMEBUFFER,null),t.viewport(0,0,e,e),t.useProgram(P);let z=(L,q,N)=>{t.activeTexture(t.TEXTURE0+L),t.bindTexture(t.TEXTURE_2D,q.tex),t.uniform1i(this.u(P,N),L)};z(0,H,"uA"),z(1,V,"uM"),z(2,b,"uW");let F=nt(a.accent)-vt,k=Math.abs(Math.atan2(Math.sin(F),Math.cos(F)))<.05;this.set(P,{uRes:[e,e],uC:[v,v],uR:g,uSC:r,uHeat:c,uBreathe:R,uAmp:f,uCore:n("core")+1.4*f+2.5*w,uGlitch:n("glitch"),uTime:d,uWakeU:a.sinceWake>=0&&a.sinceWake<=.9?a.sinceWake/.9:-1,uDoneU:y>=0&&y<=.9?y/.9:-1,uHue:k?[1,0]:[Math.cos(F),Math.sin(F)]}),t.bindVertexArray(this.quadVao),t.drawArrays(t.TRIANGLES,0,3),t.bindVertexArray(null)}buildWeb(a,t){let e=this.web,r=a.params,s=r[Y.fire],n=r[Y.scatter],{th:i,phi:h,pitch:c,R:l,C:d,S:_,amp:f,flash:A,morph:R,ring:O,heat:U}=t,y=a.stateAge,w=.07*Math.exp(-y/.55)*Math.sin(y*7.5),g=new Float32Array(e.NN),v=new Float32Array(e.NN),I=new Float32Array(e.NN);for(let u=0;u<e.NN;u++){let p=e.seed[u],b=.72+.1*Math.max(R,O)+.04*Math.sin(12*i+p)+.05*f*Math.sin(66*i+p*2),x=e.pos[u*3]*b+.035*Math.sin(i*2+p)+.02*Math.sin(i*5+p*3)+w*e.jit[u*3],T=e.pos[u*3+1]*b+.035*Math.sin(i*3+p*2)+.02*Math.cos(i*4+p)+w*e.jit[u*3+1],P=e.pos[u*3+2]*b+.035*Math.cos(i*2+p*1.7)+w*e.jit[u*3+2];[x,T,P]=yt(x,T,P,h,R,i),n>.001&&([x,T,P]=At(x,T,P,h,n*.8));let[z,F,k]=Mt(x,T,P,this.yaw,c),L=3.4/(3.4-k);g[u]=d+z*l*L,v[u]=d+F*l*L,I[u]=Math.min(1,Math.max(0,(k+1.2)/2.4))}let C=.35+.65*Math.max(R,O),H=s+.3*f+.8*A,E=new Float32Array(e.NN),M=this.pointData,X=M.length/4,W=0,V=(u,p,b,x)=>{W>=X||u<0||p<0||u>=_||p>=_||(M[W*4]=u,M[W*4+1]=p,M[W*4+2]=b,M[W*4+3]=x,W++)};for(let u=0;u<e.NE;u++){let p=e.edges[u*2],b=e.edges[u*2+1];e.dir[u]&&([p,b]=[b,p]);let x=e.bend[u]*(1+.35*Math.sin(i*3+u))+w*.6*Math.sin(u*1.7),T=(g[p]+g[b])/2-(v[b]-v[p])*x,P=(v[p]+v[b])/2+(g[b]-g[p])*x,z=Math.hypot(g[b]-g[p],v[b]-v[p]),F=Math.max(8,Math.floor(z*2)),k=(I[p]+I[b])/2,L=(.05+.16*k*k)*(C+.4*f+.3*U)*2;for(let N=0;N<F;N++){let S=N/(F-1);V((1-S)**2*g[p]+2*(1-S)*S*T+S*S*g[b],(1-S)**2*v[p]+2*(1-S)*S*P+S*S*v[b],L,0)}let q=at((H-e.rank[u])*3);if(q>0){let N=(e.off[u]+e.spd[u]*this.pulse)%1,S=Math.pow(Math.sin(Math.PI*N),.6),ot=q*(.6+1.4*k)*.55*(.45+.55*C)*(120/F)*.5;for(let Q=0;Q<F;Q++){let Z=Q/(F-1),D=Math.min(1,Math.max(0,N-Z*(.18+.1*U))),st=(1-Z)**2*S;V((1-D)**2*g[p]+2*(1-D)*D*T+D*D*g[b],(1-D)**2*v[p]+2*(1-D)*D*P+D*D*v[b],0,st*ot)}E[b]+=q*Math.exp(-(((1-N)/.12)**2)),E[p]+=q*.5*Math.exp(-((N/.12)**2))}}for(let u=0;u<e.NN;u++)V(g[u],v[u],0,.3*(.6+1.6*I[u]**2)*(1+2.5*Math.min(1.5,E[u]))*C);return W}dispose(){let a=this.gl;for(let t of Object.values(this.targets))a.deleteFramebuffer(t.fb),a.deleteTexture(t.tex);this.targets={}}};(function(){if(!document.getElementById("core"))return;let a=document.createElement("canvas");a.id="esfera",a.setAttribute("aria-hidden","true");let t=f=>!!window.matchMedia&&matchMedia(f).matches,e=t("(hover: none) and (pointer: coarse)")||(navigator.deviceMemory||8)<=4,r=K.create(a,e?28e3:6e4);if(!r)return;document.body.insertBefore(a,document.body.firstChild),document.body.classList.add("tem-esfera");let s=new j,n={idle:["idle","#37e6ff"],busy:["normal","#ffb347"],listen:["listen","#6ee7a8"],speak:["speak","#8ff4ff"],erro:["error","#ff6b5e"]},i=t("(prefers-reduced-motion: reduce)"),h="",c=0,l=0;function d(f){let A=document.body.getAttribute("data-estado")||"idle",[R,O]=n[A]||n.idle;A!==h&&(h=A,c=f);let U=Math.min(Math.round(a.clientWidth*Math.min(devicePixelRatio||1,2)),e?640:1080);U&&a.width!==U&&(a.width=a.height=U);let y=l?Math.min((f-l)/1e3,.1):.033;l=f;let w=f/1e3,g=.35+.3*Math.abs(Math.sin(w*7)*Math.sin(w*2.3));r.render({t:w,dt:y,params:s.step(R,y),stateAge:(f-c)/1e3,amp:A==="speak"?g:0,listen:A==="listen"?g:0,sinceWake:1/0,sinceDone:1/0,accent:O})}function _(f){requestAnimationFrame(_);let A=document.getElementById("np"),R=document.body.classList;document.hidden||R.contains("lock")||R.contains("foco")||A&&!A.hidden||f-l>=(e?50:33)&&d(f)}if(i){let f=()=>d(performance.now());f(),addEventListener("resize",f),new MutationObserver(f).observe(document.body,{attributes:!0,attributeFilter:["data-estado","class"]})}else requestAnimationFrame(_)})();})();
